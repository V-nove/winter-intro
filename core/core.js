import * as THREE from '../assets/vendor/three.module.min.js';

const COLS = 108;
const ROWS = 64;
const N = COLS * ROWS;
const FIELD_W = 23.76;
const FIELD_H = 14.08;

const STATE_LABEL = ['空', '雪', '光', '冰'];
const STATE_CSS = ['#32495c', '#e5f3ff', '#ffd18a', '#78d2ff'];
const STATE_RGB = [[0.24, 0.4, 0.52], [0.88, 0.96, 1.0], [1.0, 0.78, 0.45], [0.45, 0.83, 1.0]];
const OP_LABEL = { ge: '≥', le: '≤', eq: '=' };
const OP_LIST = ['ge', 'le', 'eq'];
const MAX_RULES = 8;

const PRESETS = {
  grow: {
    label: '雪光生长',
    seedType: 'grow',
    rules: [
      { s: 1, n: 1, o: 'le', c: 8, t: 2 },
      { s: 2, n: 2, o: 'le', c: 8, t: 0 },
      { s: 0, n: 1, o: 'eq', c: 2, t: 1 }
    ]
  },
  wave: {
    label: '三相波',
    seedType: 'wave',
    rules: [
      { s: 1, n: 2, o: 'ge', c: 2, t: 2 },
      { s: 2, n: 3, o: 'ge', c: 2, t: 3 },
      { s: 3, n: 1, o: 'ge', c: 2, t: 1 }
    ]
  },
  life: {
    label: '雪原生命',
    seedType: 'life',
    rules: [
      { s: 1, n: 1, o: 'ge', c: 4, t: 0 },
      { s: 1, n: 1, o: 'le', c: 1, t: 0 },
      { s: 1, n: 1, o: 'ge', c: 2, t: 1 },
      { s: 0, n: 1, o: 'eq', c: 3, t: 1 }
    ]
  },
  shimmer: {
    label: '双相雪光',
    seedType: 'flicker',
    rules: [
      { s: 1, n: 2, o: 'ge', c: 1, t: 2 },
      { s: 2, n: 1, o: 'ge', c: 1, t: 1 }
    ]
  }
};
const PRESET_ORDER = ['grow', 'wave', 'life', 'shimmer'];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

let rules = cloneRules(PRESETS.grow.rules);
let state = new Uint8Array(N);
let seedState = new Uint8Array(N);
let nextState = new Uint8Array(N);
let glow = new Float32Array(N);
let generation = 0;
let running = true;
let speed = 10;
let brush = 1;
let brushSize = 2;
let tickAcc = 0;
let counts = { 1: 0, 2: 0, 3: 0 };
let stateDirty = true;
let glowDirty = true;
let booted = false;

function cloneRules(arr) { return arr.map(r => ({ s: r.s, n: r.n, o: r.o, c: r.c, t: r.t })); }
function saveRule(r) { return { s: r.s, n: r.n, o: r.o, c: r.c, t: r.t }; }
function sameRules(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function presetKey() {
  for (const k of PRESET_ORDER) if (sameRules(rules, PRESETS[k].rules)) return k;
  return 'custom';
}
function seedTypeForRules() {
  const key = presetKey();
  return key === 'custom' ? 'generic' : PRESETS[key].seedType;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.16, 'rgba(255,255,255,.86)');
  gr.addColorStop(0.42, 'rgba(255,255,255,.24)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ scene
const canvas = $('#fieldCanvas');
const app = $('#coreApp');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 240);
const glowTex = makeGlowTexture();
let camDist = 26;
let baseShiftX = 1.25;

const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2b8ca6, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
halo.scale.setScalar(28); halo.position.set(0, 0, -4); scene.add(halo);

const mandala = new THREE.Group();
mandala.position.set(0, 0, -2.4);
scene.add(mandala);
{
  const points = [];
  const addLine = (a, b) => { points.push(a.clone(), b.clone()); };
  for (let a = 0; a < 6; a++) {
    const ang = a * Math.PI / 3 + Math.PI / 6;
    const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
    addLine(dir.clone().multiplyScalar(0.8), dir.clone().multiplyScalar(10.8));
    for (const br of [3.1, 5.0, 6.9, 8.8]) {
      const base = dir.clone().multiplyScalar(br);
      for (const side of [-1, 1]) {
        const ba = ang + side * Math.PI / 3;
        const bdir = new THREE.Vector3(Math.cos(ba), Math.sin(ba), 0);
        addLine(base, base.clone().add(bdir.clone().multiplyScalar(1.65 - br * 0.075)));
      }
    }
  }
  const lg = new THREE.BufferGeometry().setFromPoints(points);
  const lm = new THREE.LineBasicMaterial({ color: 0x7dc7e6, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  mandala.add(new THREE.LineSegments(lg, lm));
  for (let i = 0; i < 3; i++) {
    const pts = [];
    const rad = 12.2 + i * 1.5;
    for (let a = 0; a <= 120; a++) { const ang = a / 120 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0)); }
    const rg = new THREE.BufferGeometry().setFromPoints(pts);
    const ring = new THREE.Line(rg, new THREE.LineBasicMaterial({ color: i === 1 ? 0xffca8a : 0x86c9e6, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    ring.rotation.x = 0.9 + i * 0.22; ring.rotation.y = 0.3 + i * 0.2;
    mandala.add(ring);
  }
}

// dots of the automaton
const geo = new THREE.BufferGeometry();
const posArr = new Float32Array(N * 3);
const stateArr = new Float32Array(N);
const glowArr = new Float32Array(N);
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const i = r * COLS + c;
  posArr[i * 3] = -FIELD_W / 2 + (c + 0.5) / COLS * FIELD_W;
  posArr[i * 3 + 1] = -FIELD_H / 2 + (r + 0.5) / ROWS * FIELD_H;
  posArr[i * 3 + 2] = 0;
}
geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
geo.setAttribute('aState', new THREE.BufferAttribute(stateArr, 1));
geo.setAttribute('aGlow', new THREE.BufferAttribute(glowArr, 1));

const fieldVertex = `
  uniform float uTime;
  uniform float uScale;
  uniform float uW;
  uniform float uH;
  uniform float uBloom;
  attribute float aState;
  attribute float aGlow;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPulse;
  vec3 stateColor(float s) {
    if (s < 0.5) return vec3(0.24, 0.4, 0.52);
    if (s < 1.5) return vec3(0.88, 0.96, 1.0);
    if (s < 2.5) return vec3(1.0, 0.78, 0.45);
    return vec3(0.45, 0.83, 1.0);
  }
  void main() {
    vec3 col = stateColor(aState);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float live = step(0.5, aState);
    float size;
    if (uBloom > 0.5) {
      size = mix(0.0, 1.35, live) * (1.0 + aGlow * 0.45);
    } else {
      size = mix(0.045, 0.44, live) * (1.0 + aGlow * 0.45);
    }
    gl_PointSize = clamp(size * uScale / max(8.0, -mv.z), uBloom > 0.5 ? 0.0 : 1.0, 64.0);
    vec2 uv = position.xy / vec2(uW, uH) + 0.5;
    float edge = smoothstep(0.0, 0.09, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    vColor = col;
    vPulse = 0.82 + 0.18 * sin(uTime * 1.7 + position.x * 0.65 + position.y * 0.85);
    float baseA = mix(mix(0.06, 0.95, live), mix(0.0, 0.24, live), uBloom);
    vAlpha = baseA * edge * vPulse * (0.82 + aGlow * 0.32);
  }
`;
const fieldFragment = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.035, d);
    float halo = smoothstep(0.5, 0.08, d);
    float a = (core * 0.9 + halo * 0.38) * vAlpha;
    gl_FragColor = vec4(vColor * a * 1.12, a);
  }
`;
function makeFieldMaterial(bloom) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uW: { value: FIELD_W }, uH: { value: FIELD_H }, uBloom: { value: bloom ? 1 : 0 } },
    vertexShader: fieldVertex, fragmentShader: fieldFragment,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
}
const fieldMat = makeFieldMaterial(false);
const bloomMat = makeFieldMaterial(true);
const bloomPts = new THREE.Points(geo, bloomMat); bloomPts.renderOrder = 2; scene.add(bloomPts);
const fieldPts = new THREE.Points(geo, fieldMat); fieldPts.renderOrder = 3; scene.add(fieldPts);

// stars
{
  const n = 520, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 90;
    arr[i * 3 + 1] = (Math.random() - 0.5) * 48;
    arr[i * 3 + 2] = -20 - Math.random() * 45;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const m = new THREE.PointsMaterial({ map: glowTex, color: 0xc4e2f7, size: 0.22, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const stars = new THREE.Points(g, m); stars.renderOrder = 0; scene.add(stars);
}

// drifting snow
const snowCount = 360;
const snow = (() => {
  const arr = new Float32Array(snowCount * 3); const meta = [];
  for (let i = 0; i < snowCount; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 38;
    arr[i * 3 + 1] = (Math.random() - 0.5) * 26;
    arr[i * 3 + 2] = -3 + Math.random() * 16;
    meta.push({ vy: 0.15 + Math.random() * 0.4, ph: Math.random() * 6.28, vx: (Math.random() - 0.5) * 0.14 });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const m = new THREE.PointsMaterial({ map: glowTex, color: 0xd7ecff, size: 0.14, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.renderOrder = 4; scene.add(p);
  return { points: p, geo: g, meta };
})();

// brush cursor
const cursor = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xeaf6ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
cursor.scale.setScalar(0.55); cursor.visible = false; cursor.renderOrder = 8; scene.add(cursor);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  fitCamera();
}
function fitCamera() {
  const w = window.innerWidth, h = window.innerHeight, aspect = w / Math.max(1, h);
  const mobile = w <= 900;
  const needW = FIELD_W + (mobile ? 1.3 : 5.2);
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  camDist = Math.max(mobile ? 34 : 24, (needW / 2) / (Math.tan(halfFov) * aspect));
  baseShiftX = mobile ? 0 : 1.15;
  camera.position.set(baseShiftX, 2.9, camDist);
  camera.lookAt(baseShiftX, 0.15, 0);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------ simulation
function randomizeSeed(type) {
  const arr = seedState;
  for (let i = 0; i < N; i++) {
    const r = Math.random();
    if (type === 'life') arr[i] = r < 0.28 ? 1 : 0;
    else if (type === 'flicker') arr[i] = r < 0.38 ? 0 : (Math.random() < 0.5 ? 1 : 2);
    else if (type === 'grow') arr[i] = r < 0.22 ? 1 : 0;
    else if (type === 'generic') arr[i] = r < 0.34 ? 0 : 1 + Math.floor(Math.random() * 3);
    else arr[i] = r < 0.34 ? 0 : 1 + Math.floor(Math.random() * 3);
  }
  resetSim();
}
function resetSim() {
  state.set(seedState);
  generation = 0; tickAcc = 0;
  for (let i = 0; i < N; i++) glow[i] = state[i] ? 0.45 : 0;
  stateDirty = true; glowDirty = true;
  countNow(); updateStats();
}
function tickSim() {
  const rl = rules;
  let c1 = 0, c2 = 0, c3 = 0;
  for (let r = 0; r < ROWS; r++) {
    const baseRow = r * COLS;
    for (let c = 0; c < COLS; c++) {
      let n1 = 0, n2 = 0, n3 = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const rr = (r + dr + ROWS) % ROWS, base = rr * COLS;
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const s = state[base + ((c + dc + COLS) % COLS)];
          if (s === 1) n1++; else if (s === 2) n2++; else if (s === 3) n3++;
        }
      }
      const cur = state[baseRow + c];
      let out = cur;
      for (let k = 0; k < rl.length; k++) {
        const rule = rl[k];
        if (rule.s !== cur) continue;
        const n = rule.n === 0 ? 8 - n1 - n2 - n3 : rule.n === 1 ? n1 : rule.n === 2 ? n2 : n3;
        const ok = rule.o === 'ge' ? n >= rule.c : rule.o === 'le' ? n <= rule.c : n === rule.c;
        if (ok) { out = rule.t; break; }
      }
      nextState[baseRow + c] = out;
      if (out === 1) c1++; else if (out === 2) c2++; else if (out === 3) c3++;
    }
  }
  for (let i = 0; i < N; i++) { const a = state[i], b = nextState[i]; if (a !== b) glow[i] = b === 0 ? 0.55 : 1.0; }
  const tmp = state; state = nextState; nextState = tmp;
  generation++;
  counts = { 1: c1, 2: c2, 3: c3 };
  stateDirty = true; glowDirty = true;
  updateStats();
}
function countNow() {
  let c1 = 0, c2 = 0, c3 = 0;
  for (let i = 0; i < N; i++) { const s = state[i]; if (s === 1) c1++; else if (s === 2) c2++; else if (s === 3) c3++; }
  counts = { 1: c1, 2: c2, 3: c3 };
}
function updateStats() {
  const g = $('#gen'); if (g) g.textContent = String(generation);
  const s1 = $('#countSnow'), s2 = $('#countLight'), s3 = $('#countIce');
  if (s1) s1.textContent = String(counts[1] || 0);
  if (s2) s2.textContent = String(counts[2] || 0);
  if (s3) s3.textContent = String(counts[3] || 0);
}
function updateRunUI() {
  const b = $('#runBtn');
  if (b) { b.textContent = running ? '暂停' : '继续'; b.classList.toggle('is-playing', running); }
  const h = $('#runHint');
  if (h) h.textContent = running ? '世界正在生长' : '暂停中 · 你画的是下一局的开局';
}

// ------------------------------------------------------------------ pointer & painting
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hitPoint = new THREE.Vector3();
let drawing = false;
let lastCell = null;
function cellFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const p = raycaster.ray.intersectPlane(planeZ, hitPoint);
  if (!p) return null;
  const c = Math.floor((p.x + FIELD_W / 2) / FIELD_W * COLS);
  const r = Math.floor((p.y + FIELD_H / 2) / FIELD_H * ROWS);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
  return { c, r, x: -FIELD_W / 2 + (c + 0.5) / COLS * FIELD_W, y: -FIELD_H / 2 + (r + 0.5) / ROWS * FIELD_H };
}
function paintCell(cell) {
  if (!cell) return;
  const rad = brushSize - 1;
  let changed = false;
  for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
    if (dr * dr + dc * dc > rad * rad + 0.2) continue;
    const r = cell.r + dr, c = cell.c + dc;
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
    const idx = r * COLS + c;
    if (state[idx] !== brush) { state[idx] = brush; glow[idx] = brush ? 1 : 0.45; changed = true; }
    if (!running) seedState[idx] = brush;
  }
  if (changed) {
    stateDirty = true; glowDirty = true; countNow(); updateStats();
  }
}
function paintLine(a, b) {
  if (!a || !b) return;
  const steps = Math.max(Math.abs(b.c - a.c), Math.abs(b.r - a.r));
  if (steps === 0) { paintCell(b); return; }
  for (let i = 1; i <= steps; i++) {
    paintCell({ c: Math.round(a.c + (b.c - a.c) * i / steps), r: Math.round(a.r + (b.r - a.r) * i / steps) });
  }
}
canvas.addEventListener('pointerdown', (e) => {
  drawing = true; lastCell = null;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  const cell = cellFromEvent(e);
  if (cell) { paintCell(cell); lastCell = cell; }
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  const cell = cellFromEvent(e);
  if (cell) {
    cursor.visible = true; cursor.position.set(cell.x, cell.y, 0.22);
    const col = brush === 0 ? '#eaf6ff' : STATE_CSS[brush];
    cursor.material.color.set(col);
    cursor.scale.setScalar(0.45 + brushSize * 0.18);
  } else cursor.visible = false;
  if (drawing && cell) {
    if (lastCell) paintLine(lastCell, cell); else paintCell(cell);
    lastCell = cell;
  }
});
function stopDraw(e) {
  drawing = false; lastCell = null;
  if (e && e.pointerId != null) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) {} }
}
canvas.addEventListener('pointerup', stopDraw);
canvas.addEventListener('pointercancel', stopDraw);
canvas.addEventListener('pointerleave', () => { cursor.visible = false; if (!drawing) lastCell = null; });

// ------------------------------------------------------------------ UI
function makeOption(value, label) { const o = document.createElement('option'); o.value = String(value); o.textContent = label; return o; }
function makeSelect(kind, value, ruleIndex, key) {
  const sel = document.createElement('select');
  sel.className = 'ruleSel ' + kind + 'Sel';
  sel.dataset.i = String(ruleIndex); sel.dataset.k = key;
  if (kind === 'state') {
    for (let s = 0; s < 4; s++) sel.appendChild(makeOption(s, STATE_LABEL[s]));
    sel.classList.add('st-' + value);
  } else if (kind === 'op') {
    for (const op of OP_LIST) sel.appendChild(makeOption(op, OP_LABEL[op]));
  } else if (kind === 'count') {
    for (let c = 0; c <= 8; c++) sel.appendChild(makeOption(c, String(c)));
  }
  sel.value = String(value);
  return sel;
}
function renderRules() {
  const list = $('#rulesList'); if (!list) return;
  list.textContent = '';
  const addText = (text) => { const el = document.createElement('span'); el.className = 'ruleTxt'; el.textContent = text; return el; };
  rules.forEach((rule, i) => {
    const card = document.createElement('div'); card.className = 'ruleCard';
    const no = document.createElement('span'); no.className = 'ruleNo'; no.textContent = String(i + 1).padStart(2, '0');
    const body = document.createElement('div'); body.className = 'ruleBody';
    const sSel = makeSelect('state', rule.s, i, 's');
    const nSel = makeSelect('state', rule.n, i, 'n');
    const opSel = makeSelect('op', rule.o, i, 'o');
    const cSel = makeSelect('count', rule.c, i, 'c');
    const tSel = makeSelect('state', rule.t, i, 't');
    const line1 = document.createElement('div'); line1.className = 'ruleLine';
    line1.append(addText('若这格是'), sSel, addText('周围'), nSel, opSel, cSel, addText('个'));
    const line2 = document.createElement('div'); line2.className = 'ruleLine ruleLine--result';
    const tools = document.createElement('span'); tools.className = 'ruleTools';
    const up = document.createElement('button'); up.type = 'button'; up.dataset.act = 'up'; up.dataset.i = String(i); up.title = '上移'; up.textContent = '↑';
    const down = document.createElement('button'); down.type = 'button'; down.dataset.act = 'down'; down.dataset.i = String(i); down.title = '下移'; down.textContent = '↓';
    const del = document.createElement('button'); del.type = 'button'; del.dataset.act = 'del'; del.dataset.i = String(i); del.title = '删除'; del.textContent = '×';
    tools.append(up, down, del);
    line2.append(addText('→ 变成'), tSel, tools);
    body.append(line1, line2);
    card.append(no, body); list.appendChild(card);
  });
  const rc = $('#ruleCount'); if (rc) rc.textContent = `${rules.length} / ${MAX_RULES}`;
  renderPresetChips();
  const add = $('#addRuleBtn'); if (add) add.disabled = rules.length >= MAX_RULES;
}
function renderPresetChips() {
  const key = presetKey();
  $$('#presetChips .presetChip').forEach(b => b.classList.toggle('is-on', b.dataset.preset === key));
}
function applyPreset(key, opts = {}) {
  const p = PRESETS[key]; if (!p) return;
  rules = cloneRules(p.rules);
  randomizeSeed(p.seedType);
  running = true; updateRunUI();
  renderRules();
  if (!opts.silent) showToast(`已换上「${p.label}」。改任意一格，它就是你的律。`, 2800);
}
function updateBrushUI() {
  $$('#brushPalette .brushBtn').forEach(b => b.classList.toggle('is-on', Number(b.dataset.brush) === brush));
  const s = $('#brushSize'); if (s) s.textContent = String(brushSize);
}
let toastTimer = 0;
function showToast(text, ms = 2600) {
  const el = $('#toast'); if (!el) return;
  el.textContent = text; el.classList.add('is-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

// share encoding
function b64u(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64uText(text) { return b64u(new TextEncoder().encode(text)); }
function unb64uText(str) { return new TextDecoder().decode(unb64u(str)); }
function packStates(arr) {
  const bytes = new Uint8Array(Math.ceil(N / 4));
  for (let i = 0; i < N; i++) bytes[i >> 2] |= (arr[i] & 3) << ((i & 3) * 2);
  return b64u(bytes);
}
function unpackStates(str) {
  const bytes = unb64u(str); if (bytes.length !== Math.ceil(N / 4)) return null;
  const arr = new Uint8Array(N);
  for (let i = 0; i < N; i++) arr[i] = (bytes[i >> 2] >> ((i & 3) * 2)) & 3;
  return arr;
}
function shareLink() {
  const payload = { v: 1, r: rules.map(r => [r.s, r.n, r.o, r.c, r.t]), d: packStates(seedState) };
  const encoded = b64uText(JSON.stringify(payload));
  const url = location.origin + location.pathname + '#p=' + encoded;
  try { history.replaceState(null, '', '#p=' + encoded); } catch (e) { /* ignore */ }
  return url;
}
function loadFromHash() {
  const m = /(?:^|[#&])p=([^&]+)/.exec(location.hash);
  if (!m) return false;
  try {
    const obj = JSON.parse(unb64uText(m[1]));
    if (!obj || !Array.isArray(obj.r) || !obj.d) return false;
    const arr = unpackStates(obj.d); if (!arr) return false;
    const rr = obj.r.slice(0, MAX_RULES).map(a => {
      if (!Array.isArray(a) || a.length < 5) return null;
      const s = Number(a[0]), n = Number(a[1]), o = String(a[2]), c = Number(a[3]), t = Number(a[4]);
      if (!Number.isInteger(s) || s < 0 || s > 3 || !Number.isInteger(n) || n < 0 || n > 3 || !OP_LABEL[o] || !Number.isFinite(c) || !Number.isInteger(t) || t < 0 || t > 3) return null;
      return { s, n, o, c: Math.max(0, Math.min(8, Math.round(c))), t };
    }).filter(Boolean);
    if (!rr.length) return false;
    rules = rr; seedState = arr; resetSim(); return true;
  } catch (e) { return false; }
}

// ------------------------------------------------------------------ animation
let lastTime = performance.now();
let raf = 0;
function animate(now) {
  raf = requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
  const t = now / 1000;

  if (running) {
    tickAcc += dt;
    const stepDur = 1 / Math.max(1, speed);
    let guard = 0;
    while (tickAcc >= stepDur && guard++ < 3) { tickSim(); tickAcc -= stepDur; }
  } else tickAcc = 0;

  // decay glows
  const decay = Math.exp(-dt * 3.4);
  for (let i = 0; i < N; i++) {
    const g = glow[i];
    if (g > 0.002) { glow[i] = g * decay; glowArr[i] = glow[i]; }
    else if (glowArr[i] !== 0) { glow[i] = 0; glowArr[i] = 0; }
  }
  geo.attributes.aGlow.needsUpdate = true;
  if (stateDirty) {
    for (let i = 0; i < N; i++) stateArr[i] = state[i];
    geo.attributes.aState.needsUpdate = true; stateDirty = false;
  }

  // camera drift
  camera.position.x = baseShiftX + Math.sin(t * 0.055) * 0.22;
  camera.position.y = 2.9 + Math.sin(t * 0.043) * 0.1;
  camera.position.z = camDist + Math.cos(t * 0.05) * 0.28;
  camera.lookAt(baseShiftX, 0.15, 0);
  const scale = (window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 0.43;
  fieldMat.uniforms.uTime.value = t; bloomMat.uniforms.uTime.value = t;
  fieldMat.uniforms.uScale.value = scale; bloomMat.uniforms.uScale.value = scale;
  mandala.rotation.z += dt * 0.024;
  halo.material.opacity = 0.17 + 0.025 * Math.sin(t * 0.4);

  // snow
  const sp = snow.geo.attributes.position.array;
  for (let i = 0; i < snowCount; i++) {
    const meta = snow.meta[i];
    sp[i * 3] += (Math.sin(t * 0.3 + meta.ph) * 0.08 + meta.vx) * dt * 2.5;
    sp[i * 3 + 1] -= meta.vy * dt;
    sp[i * 3 + 2] += Math.sin(t * 0.2 + meta.ph * 1.2) * 0.02 * dt;
    if (sp[i * 3 + 1] < -15) { sp[i * 3 + 1] = 15; sp[i * 3] = (Math.random() - 0.5) * 38; }
  }
  snow.geo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
}

// ------------------------------------------------------------------ boot & UI bindings
function bindUI() {
  $('#brushPalette').addEventListener('click', (e) => {
    const b = e.target.closest('.brushBtn'); if (!b) return;
    brush = Number(b.dataset.brush); updateBrushUI();
  });
  $('#brushDown').addEventListener('click', () => { brushSize = Math.max(1, brushSize - 1); updateBrushUI(); });
  $('#brushUp').addEventListener('click', () => { brushSize = Math.min(4, brushSize + 1); updateBrushUI(); });
  $('#runBtn').addEventListener('click', () => { running = !running; tickAcc = 0; lastTime = performance.now(); updateRunUI(); });
  $('#stepBtn').addEventListener('click', () => { running = false; updateRunUI(); tickSim(); });
  $('#resetBtn').addEventListener('click', () => { running = true; tickAcc = 0; resetSim(); updateRunUI(); });
  $('#randomBtn').addEventListener('click', () => { randomizeSeed(seedTypeForRules()); running = true; updateRunUI(); });
  $('#clearBtn').addEventListener('click', () => {
    state.fill(0); seedState.fill(0); generation = 0; tickAcc = 0; running = false;
    glow.fill(0); for (let i = 0; i < N; i++) glowArr[i] = 0;
    counts = { 1: 0, 2: 0, 3: 0 }; stateDirty = true; glowDirty = true; updateStats(); updateRunUI();
  });
  $('#speedSel').addEventListener('change', (e) => { speed = Math.max(2, Math.min(30, Number(e.target.value) || 10)); tickAcc = 0; });
  $('#shareBtn').addEventListener('click', async () => {
    const url = shareLink();
    try { await navigator.clipboard.writeText(url); showToast('已复制 · 发给别人，他们打开的就是同一片雪原。', 2800); }
    catch (e) { showToast('链接已写进地址栏，复制地址栏即可分享。', 3200); }
  });
  $('#presetChips').addEventListener('click', (e) => {
    const b = e.target.closest('.presetChip'); if (!b) return;
    applyPreset(b.dataset.preset);
  });
  $('#rulesList').addEventListener('change', (e) => {
    const sel = e.target.closest('select'); if (!sel) return;
    const i = Number(sel.dataset.i), k = sel.dataset.k; const rule = rules[i]; if (!rule) return;
    if (k === 's' || k === 'n' || k === 't') {
      rule[k] = Number(sel.value);
      sel.classList.remove('st-0', 'st-1', 'st-2', 'st-3'); sel.classList.add('st-' + rule[k]);
    } else if (k === 'o') rule.o = sel.value;
    else if (k === 'c') rule.c = Math.max(0, Math.min(8, Number(sel.value) || 0));
    renderPresetChips();
  });
  $('#rulesList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'del') rules.splice(i, 1);
    else if (act === 'up' && i > 0) [rules[i - 1], rules[i]] = [rules[i], rules[i - 1]];
    else if (act === 'down' && i < rules.length - 1) [rules[i + 1], rules[i]] = [rules[i], rules[i + 1]];
    renderRules();
  });
  $('#addRuleBtn').addEventListener('click', () => {
    if (rules.length >= MAX_RULES) { showToast('最多八条雪律；先删一条或改一条。', 2400); return; }
    rules.push({ s: 1, n: 2, o: 'ge', c: 1, t: 2 });
    renderRules();
  });
  $('#rulesToggle').addEventListener('click', () => {
    const open = app.classList.toggle('is-rules-open');
    updateRulesToggle(open);
  });
  $('#rulesClose').addEventListener('click', () => { app.classList.remove('is-rules-open'); updateRulesToggle(false); });
}
function updateRulesToggle(open) {
  const b = $('#rulesToggle'); if (b) { b.setAttribute('aria-expanded', String(!!open)); b.classList.toggle('is-on', !!open); }
}
function boot() {
  bindUI(); resize(); updateBrushUI(); updateRunUI(); renderRules();
  let loaded = false;
  try { loaded = loadFromHash(); } catch (e) { loaded = false; }
  if (!loaded) { rules = cloneRules(PRESETS.grow.rules); randomizeSeed('grow'); }
  running = true; updateRunUI(); renderRules(); updateStats();
  if (window.innerWidth > 900) { app.classList.add('is-rules-open'); updateRulesToggle(true); } else updateRulesToggle(false);
  app.classList.remove('is-loading'); requestAnimationFrame(() => app.classList.add('is-ready'));
  const bootEl = $('#boot'); if (bootEl) setTimeout(() => bootEl.classList.add('is-gone'), 500);
  requestAnimationFrame(animate);
  window.__coreDebug = {
    getState: () => ({ generation, running, speed, counts, rules: cloneRules(rules) }),
    tick: () => tickSim(),
    paint: (c, r, s) => { if (c >= 0 && c < COLS && r >= 0 && r < ROWS) { state[r * COLS + c] = s; if (!running) seedState[r * COLS + c] = s; stateDirty = true; countNow(); updateStats(); } }
  };
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
