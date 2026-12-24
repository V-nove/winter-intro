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
    seedType: 'snowflake',
    randomType: 'grow',
    rules: [
      { s: 1, n: 1, o: 'le', c: 8, t: 2 },
      { s: 2, n: 2, o: 'le', c: 8, t: 0 },
      { s: 0, n: 1, o: 'eq', c: 2, t: 1 }
    ]
  },
  wave: {
    label: '三相波',
    seedType: 'wave',
    randomType: 'wave',
    rules: [
      { s: 1, n: 2, o: 'ge', c: 2, t: 2 },
      { s: 2, n: 3, o: 'ge', c: 2, t: 3 },
      { s: 3, n: 1, o: 'ge', c: 2, t: 1 }
    ]
  },
  life: {
    label: '雪原生命',
    seedType: 'rpentomino',
    randomType: 'life',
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
    randomType: 'flicker',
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
let introStart = 0;
const sectorEnergy = new Float32Array(6);
let globalEnergy = 0;
let lastFlipCells = [];

function cloneRules(arr) { return arr.map(r => ({ s: r.s, n: r.n, o: r.o, c: r.c, t: r.t })); }
function saveRule(r) { return { s: r.s, n: r.n, o: r.o, c: r.c, t: r.t }; }
function sameRules(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function presetKey() {
  for (const k of PRESET_ORDER) if (sameRules(rules, PRESETS[k].rules)) return k;
  return 'custom';
}
function seedTypeForRules() {
  const key = presetKey();
  return key === 'custom' ? 'generic' : (PRESETS[key].randomType || PRESETS[key].seedType);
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

function makeRingTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 72, 128, 128, 127);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.58, 'rgba(190,235,255,0)');
  gr.addColorStop(0.79, 'rgba(190,235,255,.52)');
  gr.addColorStop(0.88, 'rgba(255,232,196,.9)');
  gr.addColorStop(0.94, 'rgba(190,235,255,.24)');
  gr.addColorStop(1, 'rgba(190,235,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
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

// ---------------------------------------------------------------- the machine behind the lens
// six arms, a crystal heart, orbital rings; all of it is driven by what the automaton does
const machine = new THREE.Group();
machine.position.set(0, 0, -2.35);
scene.add(machine);

// rim of the crystal lens that holds the living field
const lensRim = new THREE.Group();
scene.add(lensRim);
for (let k = 0; k < 2; k++) {
  const pts = [];
  const f = 1 - k * 0.05;
  for (let i = 0; i <= 200; i++) {
    const th = i / 200 * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(th) * FIELD_W * 0.5 * f, Math.sin(th) * FIELD_H * 0.5 * f, -0.28 - k * 0.05));
  }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.LineBasicMaterial({ color: k ? 0xffd29a : 0x8ad5f3, transparent: true, opacity: k ? 0.2 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const line = new THREE.LineLoop(g, m); line.renderOrder = 1; lensRim.add(line);
}

const shockwaveMat = new THREE.MeshBasicMaterial({ map: makeRingTexture(), color: 0xcdeeff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
const shockwave = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shockwaveMat);
shockwave.position.set(0, 0, 0.35); shockwave.visible = false; shockwave.renderOrder = 5; scene.add(shockwave);
let shockT = 0;
function fireShock() { shockT = 1; }

// crystal heart
const heartMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uEnergy: { value: 0 } },
  vertexShader: `
    varying vec3 vN; varying vec3 vV;
    void main() {
      vN = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    uniform float uTime; uniform float uEnergy;
    varying vec3 vN; varying vec3 vV;
    void main() {
      float fres = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 2.1);
      vec3 cool = vec3(0.36, 0.72, 0.96);
      vec3 warm = vec3(1.0, 0.82, 0.56);
      vec3 col = mix(cool, warm, 0.42 + 0.25 * sin(uTime * 0.65));
      float glow = 0.07 + fres * 0.82 + uEnergy * 0.28;
      gl_FragColor = vec4(col * glow, 0.8);
    }
  `,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
});
const heart = new THREE.Group();
heart.position.set(0, 0, 0.15);
machine.add(heart);
const heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd39a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
heartGlow.scale.setScalar(4.4); heartGlow.position.z = -0.4; heartGlow.renderOrder = 1; heart.add(heartGlow);
const heartOuter = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), heartMat); heartOuter.renderOrder = 1; heart.add(heartOuter);
const heartInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); heartInner.renderOrder = 1; heart.add(heartInner);

const octaGeo = new THREE.OctahedronGeometry(1, 0);
const arms = [];
const ringObjs = [];
for (let a = 0; a < 6; a++) {
  const baseAngle = a * Math.PI / 3 + Math.PI / 6;
  const group = new THREE.Group();
  group.rotation.z = baseAngle;
  machine.add(group);
  const linePoints = [];
  const shardXf = [];
  const tipPoints = [];
  const segs = [];
  const addSeg = (ax, ay, bx, by, z, width = 1) => {
    linePoints.push(new THREE.Vector3(ax, ay, z), new THREE.Vector3(bx, by, z));
    segs.push({ ax, ay, bx, by, z, width });
  };
  const addDots = (x, y, z) => tipPoints.push(x, y, z);
  const dir = (ang, len) => new THREE.Vector2(Math.cos(ang) * len, Math.sin(ang) * len);

  // main shaft (local +X)
  addSeg(0.95, 0, 10.4, 0, 0);
  addDots(10.4, 0, 0.05);
  for (const r of [2.1, 3.3, 4.5, 5.7, 6.9, 8.1, 9.2]) {
    const base = new THREE.Vector2(r, 0);
    const len = 2.0 - r * 0.095;
    for (const side of [-1, 1]) {
      const ang = side * Math.PI / 3;
      const tip = base.clone().add(dir(ang, len));
      addSeg(base.x, base.y, tip.x, tip.y, 0);
      addDots(tip.x, tip.y, 0);
      // one fine sub-branch at 60% along each branch
      const mid = base.clone().add(dir(ang, len * 0.58));
      const subAng = ang + side * Math.PI / 3.4;
      const sub = mid.clone().add(dir(subAng, len * 0.4));
      addSeg(mid.x, mid.y, sub.x, sub.y, 0);
      addDots(sub.x, sub.y, 0);
    }
  }
  // instanced ice shards along all segments
  const addShards = (sg, n) => {
    const dx = sg.bx - sg.ax, dy = sg.by - sg.ay, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const p = new THREE.Vector3(sg.ax + dx * f, sg.ay + dy * f, sg.z + (Math.random() - 0.5) * 0.22);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang + (Math.random() - 0.5) * 0.24));
      const sx = Math.max(0.12, Math.min(0.78, len / n * (0.48 + Math.random() * 0.18))) * (sg.width || 1);
      const sy = (0.075 + Math.random() * 0.085) * (sg.width || 1);
      const sz = (0.06 + Math.random() * 0.07) * (sg.width || 1);
      shardXf.push({ p, q, s: new THREE.Vector3(sx, sy, sz) });
    }
  };
  for (let k = 0; k < segs.length; k++) {
    const sg = segs[k];
    addShards(sg, k === 0 ? 18 : (Math.hypot(sg.bx - sg.ax, sg.by - sg.ay) > 1.2 ? 4 : 2));
  }
  const lineMat = new THREE.LineBasicMaterial({ color: 0x9ddaf7, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePoints), lineMat); line.renderOrder = 1; group.add(line);
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xb5e7ff, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const shards = new THREE.InstancedMesh(octaGeo, shardMat, shardXf.length);
  const m4 = new THREE.Matrix4();
  for (let k = 0; k < shardXf.length; k++) { const xf = shardXf[k]; m4.compose(xf.p, xf.q, xf.s); shards.setMatrixAt(k, m4); }
  shards.instanceMatrix.needsUpdate = true; shards.renderOrder = 1; group.add(shards);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.Float32BufferAttribute(tipPoints, 3));
  const pMat = new THREE.PointsMaterial({ map: glowTex, color: 0xd7efff, size: 0.34, transparent: true, opacity: 0.86, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(pGeo, pMat); pts.renderOrder = 1; group.add(pts);
  const flows = [];
  for (let k = 0; k < 2; k++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: k ? 0xffd9a6 : 0xa9e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    spr.scale.setScalar(k ? 0.36 : 0.28); spr.position.set(2.2, 0, 0.35); spr.renderOrder = 1; group.add(spr); flows.push(spr);
  }
  arms.push({ group, baseAngle, lineMat, shardMat, pMat, flows, phase: Math.random() * 6.28, energy: 0 });
}

// orbital rings and their beads
for (let i = 0; i < 4; i++) {
  const radius = 8.55 + i * 1.05;
  const pts = [];
  for (let a = 0; a <= 180; a++) { const ang = a / 180 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(ang) * radius, Math.sin(ang) * radius, 0)); }
  const ringMat = new THREE.LineBasicMaterial({ color: i % 2 ? 0xffce96 : 0x82cfee, transparent: true, opacity: 0.13 + i * 0.012, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat); line.renderOrder = 0;
  const g = new THREE.Group(); g.position.set(0, 0, -0.2 - i * 0.02); g.rotation.x = 0.95 + i * 0.17; g.rotation.y = 0.22 + i * 0.18; g.add(line);
  const beads = [];
  for (let b = 0; b < 2; b++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i % 2 ? 0xffd7a0 : 0x9ddeff, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    spr.scale.setScalar(0.28 + b * 0.08); g.add(spr);
    beads.push({ spr, angle: Math.random() * 6.28, speed: (i % 2 ? -1 : 1) * (0.1 + i * 0.025 + b * 0.02) });
  }
  machine.add(g);
  ringObjs.push({ group: g, radius, beads, ringMat, baseX: g.rotation.x, baseY: g.rotation.y, phase: Math.random() * 6.28 });
}

// how each cell of the field maps to one of the six arms
const cellSector = new Uint8Array(N);
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const x = -FIELD_W / 2 + (c + 0.5) / COLS * FIELD_W;
  const y = -FIELD_H / 2 + (r + 0.5) / ROWS * FIELD_H;
  const ang = Math.atan2(y, x);
  let sec = Math.floor(((ang - Math.PI / 6 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 3));
  cellSector[r * COLS + c] = sec % 6;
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
    float edge = smoothstep(1.035, 0.86, length((uv - 0.5) * 2.0));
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
  const needW = FIELD_W + (mobile ? 2.0 : 4.8);
  const needH = mobile ? 18 : 23.4;
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const distW = (needW / 2) / (Math.tan(halfFov) * aspect);
  const distH = (needH / 2) / Math.tan(halfFov);
  camDist = Math.max(mobile ? 34 : 24, distW, distH);
  baseShiftX = mobile ? 0 : 0.85;
  camera.position.set(baseShiftX, 2.9, camDist);
  camera.lookAt(baseShiftX, 0.15, -0.4);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------ simulation
function randomizeSeed(type) {
  const arr = seedState;
  const put = (c, r, v = 1) => { if (c >= 0 && c < COLS && r >= 0 && r < ROWS) arr[r * COLS + c] = v; };
  if (type === 'snowflake') {
    // a six-armed snow crystal: under 雪光生长 it blooms, then bleeds back into cold dust
    arr.fill(0);
    const cx = (COLS - 1) / 2, cy = (ROWS - 1) / 2;
    for (let a = 0; a < 6; a++) {
      const ang = a * Math.PI / 3 + Math.PI / 6;
      for (let rr = 1; rr <= 14; rr++) {
        const c = Math.round(cx + Math.cos(ang) * rr), r = Math.round(cy + Math.sin(ang) * rr * 0.62);
        put(c, r, 1);
        if (rr === 4 || rr === 7 || rr === 10) {
          for (const side of [-1, 1]) for (let k = 1; k <= 2; k++) {
            const ba = ang + side * Math.PI / 3;
            put(Math.round(c + Math.cos(ba) * k), Math.round(r + Math.sin(ba) * k * 0.62), 1);
          }
        }
      }
    }
    // a little surviving dust so the snowfield does not die after the bloom fades
    for (let i = 0; i < N; i++) if (!arr[i] && Math.random() < 0.055) arr[i] = 1;
  } else if (type === 'rpentomino') {
    arr.fill(0);
    const cx = Math.floor(COLS / 2), cy = Math.floor(ROWS / 2);
    for (const [dc, dr] of [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]) put(cx + dc, cy + dr, 1);
  } else {
    for (let i = 0; i < N; i++) {
      const r = Math.random();
      if (type === 'life') arr[i] = r < 0.28 ? 1 : 0;
      else if (type === 'flicker') arr[i] = r < 0.38 ? 0 : (Math.random() < 0.5 ? 1 : 2);
      else if (type === 'grow') arr[i] = r < 0.22 ? 1 : 0;
      else if (type === 'generic') arr[i] = r < 0.34 ? 0 : 1 + Math.floor(Math.random() * 3);
      else arr[i] = r < 0.34 ? 0 : 1 + Math.floor(Math.random() * 3);
    }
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
  let flips = 0; lastFlipCells = [];
  for (let i = 0; i < N; i++) {
    const a = state[i], b = nextState[i];
    if (a !== b) {
      glow[i] = b === 0 ? 0.55 : 1.0; flips++;
      const sec = cellSector[i]; sectorEnergy[sec] = Math.min(1.5, sectorEnergy[sec] + 0.0065);
      if (lastFlipCells.length < 28) lastFlipCells.push(i);
    }
  }
  const tmp = state; state = nextState; nextState = tmp;
  generation++;
  counts = { 1: c1, 2: c2, 3: c3 };
  globalEnergy = Math.min(1.5, globalEnergy + flips / N * 1.8);
  stateDirty = true; glowDirty = true;
  updateStats();
  if (flips && audio.on) audio.onTick(lastFlipCells, flips);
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
  const epx = p.x / (FIELD_W * 0.5), epy = p.y / (FIELD_H * 0.5);
  if (epx * epx + epy * epy > 0.965) return null;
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
    if (state[idx] !== brush) {
      state[idx] = brush; glow[idx] = brush ? 1 : 0.45; changed = true;
      if (shared.online && !shared.isLeader) {
        shared.optimistic.set(idx, brush); shared.strokeCells.set(idx, brush);
        shared.optimisticUntil = performance.now() + 1700;
        scheduleSharedStroke();
      }
    }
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
  if (shared.online) flushSharedStroke();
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
  if (shared.online) applySharedGating(true);
}
function renderPresetChips() {
  const key = presetKey();
  $$('#presetChips .presetChip').forEach(b => b.classList.toggle('is-on', b.dataset.preset === key));
}
function applyPreset(key, opts = {}) {
  const p = PRESETS[key]; if (!p) return;
  rules = cloneRules(p.rules);
  randomizeSeed(p.seedType);
  running = true; updateRunUI(); renderRules(); fireShock();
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

function updateMachine(dt, t) {
  const total = Math.min(1.25, globalEnergy);
  const breath = 0.5 + 0.5 * Math.sin(t * 1.25);
  heartMat.uniforms.uTime.value = t;
  heartMat.uniforms.uEnergy.value = total;
  heartOuter.rotation.y = t * 0.2; heartOuter.rotation.x = Math.sin(t * 0.18) * 0.22;
  heartInner.rotation.y = -t * 0.34; heartInner.rotation.x = t * 0.2;
  heart.scale.setScalar(1 + 0.055 * Math.sin(t * 1.45) + total * 0.13);
  heartGlow.material.opacity = 0.2 + 0.07 * breath + total * 0.17;

  for (let i = 0; i < arms.length; i++) {
    const arm = arms[i], e = sectorEnergy[i];
    arm.group.rotation.z = arm.baseAngle + Math.sin(t * 0.16 + arm.phase) * 0.011 + e * 0.042;
    arm.group.position.z = e * 0.46;
    arm.group.scale.setScalar(1 + e * 0.022);
    arm.lineMat.opacity = 0.24 + e * 0.22;
    arm.shardMat.opacity = 0.28 + e * 0.2;
    arm.pMat.opacity = 0.6 + e * 0.25;
    for (let k = 0; k < arm.flows.length; k++) {
      const spr = arm.flows[k];
      spr.material.opacity = Math.max(0, Math.min(0.9, e * 1.4 - 0.08));
      const rr = 1.6 + ((t * (1.5 + k * 0.43) + arm.phase + k * 0.37) % 1) * 8.4;
      spr.position.set(rr, 0, 0.32);
    }
  }
  const spin = 0.8 + total * 1.9;
  for (let i = 0; i < ringObjs.length; i++) {
    const ring = ringObjs[i];
    ring.group.rotation.z += dt * (0.045 + i * 0.009) * spin;
    ring.group.rotation.x = ring.baseX + Math.sin(t * 0.11 + ring.phase) * 0.055;
    ring.group.rotation.y = ring.baseY + Math.cos(t * 0.09 + ring.phase) * 0.04;
    ring.ringMat.opacity = 0.1 + total * 0.14 + i * 0.008;
    for (let k = 0; k < ring.beads.length; k++) {
      const b = ring.beads[k]; const ang = b.angle + t * b.speed * (1 + total * 1.5);
      b.spr.position.set(Math.cos(ang) * ring.radius, Math.sin(ang) * ring.radius, 0.07);
      b.spr.material.opacity = 0.38 + 0.26 * (0.5 + 0.5 * Math.sin(t * 1.2 + k * 2.1 + i));
    }
  }
  halo.material.opacity = 0.15 + 0.03 * Math.sin(t * 0.4) + total * 0.06;
}

// ------------------------------------------------------------------ living sound
const audio = (() => {
  let ctx = null, master = null, delay = null, feedback = null;
  let on = false, lastNote = 0;
  const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  function build() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.0001; master.connect(ctx.destination);
    // icy echo farm
    delay = ctx.createDelay(1.4); delay.delayTime.value = 0.42;
    feedback = ctx.createGain(); feedback.gain.value = 0.3;
    const damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 1900;
    delay.connect(damp); damp.connect(feedback); feedback.connect(delay); delay.connect(master);

    // low, slow breath of the machine
    const droneGain = ctx.createGain(); droneGain.gain.value = 0.052;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 430; lp.Q.value = 0.7;
    lp.connect(droneGain); droneGain.connect(master);
    [55, 82.41, 110, 146.83].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = (i - 1.5) * 3;
      const g = ctx.createGain(); g.gain.value = i === 0 ? 0.62 : 0.3;
      o.connect(g); g.connect(lp); o.start();
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 110; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  }

  function chime(freq, vel = 0.05, pan = 0) {
    if (!ctx || !on) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2.006;
    const g = ctx.createGain(), g2 = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vel, now + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    g2.gain.setValueAtTime(0.0001, now); g2.gain.exponentialRampToValueAtTime(vel * 0.26, now + 0.012); g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    o.connect(g); o2.connect(g2);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); g2.connect(p); p.connect(master); p.connect(delay);
    } else { g.connect(master); g2.connect(master); g.connect(delay); }
    o.start(now); o2.start(now); o.stop(now + 2.05); o2.stop(now + 1.2);
  }

  function onTick(cells, flips) {
    if (!ctx || !on || !cells.length) return;
    const now = performance.now();
    if (now - lastNote < 180) return;
    lastNote = now;
    const pick = cells[Math.floor(Math.random() * cells.length)];
    const c = pick % COLS, r = Math.floor(pick / COLS), sec = cellSector[pick];
    let freq = SCALE[(sec * 2 + (r % 3)) % SCALE.length];
    if (Math.random() < 0.34) freq *= 0.5;
    chime(freq, Math.min(0.082, 0.026 + flips / N * 0.48), (c / COLS - 0.5) * 1.15);
    if (flips > 700 && Math.random() < 0.32) {
      const f2 = freq * 1.5, p2 = (0.5 - c / COLS) * 0.8;
      setTimeout(() => { if (on) chime(f2, 0.026, p2); }, 150);
    }
  }

  function setOn(v) {
    if (!ctx) build();
    if (!ctx) return false;
    on = v;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? 0.15 : 0.0001, ctx.currentTime, 0.45);
    return on;
  }
  function toggle() { return setOn(!on); }
  return { toggle, onTick, chime, get on() { return on; } };
})();

// ------------------------------------------------------------------ shared persistent snow world
const CORE_ENV = 'mid-monkey-d0ghm6an98f9767bf';
const CORE_REGION = 'ap-shanghai';
const CORE_BRIDGE_SRC = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/core-bridge.html';
const CORE_KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImFhODU1NWU2LWMzZjMtNDdjNi1hNDI3LTdiNzA0NDNlMGJiZCJ9.eyJpc3MiOiJodHRwczovL21pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYuYXAtc2hhbmdoYWkudGNiLWFwaS50ZW5jZW50Y2xvdWRhcGkuY29tIiwic3ViIjoiYW5vbiIsImF1ZCI6Im1pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYiLCJleHAiOjQxMDE4MTAxNzAsImlhdCI6MTc5ODEyNjk3MCwibm9uY2UiOiJTQjBTZzlaTVM2YW41SjM5b0hzMUlRIiwiYXRfaGFzaCI6IlNCMFNnOVpNUzZhbjVKMzlvSHMxSVEiLCJuYW1lIjoiQW5vbnltb3VzIiwic2NvcGUiOiJhbm9ueW1vdXMiLCJwcm9qZWN0X2lkIjoibWlkLW1vbmtleS1kMGdobTZhbjk4Zjk3NjdiZiIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.kGy4jCR4epCAI2R8PJeWJrCkX34AwCu53boqTVDKcBbf2TZRidjd7Oq6NMG-IOjzod2IKEghNrQm57pvvHVPolYjpomG05J0VvCqJDquWV-JgkVUGrgqfQKvcK2eOdgCsnvOIlzSWoLPJ4aWvBbQURcYUc26E9VhjmARnMhncB_DWAo0HGXhphwuIpuHotY_E7NsRMWZIIYjTNE3jxa2g-isMjWSo4O2-qQ_trlr6WkOIF5FytRgUzdm1222EWMiAAF_2WJLOklu43PB7iWU49kiZmtJdCz0Wf54OyBooPthbtneDZO9KLEO9q7n2OLlv7DpGquC1bJ6kOA3Wn3_2A';
function makeClientId() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
}
const shared = {
  started: false, online: false, isLeader: false, db: null, app: null, clientId: makeClientId(),
  busy: false, timer: 0, lastClaimTry: 0, rulesEditUntil: 0, rulesPushTimer: 0,
  strokeTimer: 0, flushBusy: false, flushAgain: false, errors: 0,
  optimistic: new Map(), strokeCells: new Map(), optimisticUntil: 0,
  bridge: false, bridgeFrame: null, bridgeSeq: 0, bridgePending: new Map(), bridgeReady: null,
  people: 1, presenceTimer: 0
};

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(label || 'timeout')), ms))
  ]);
}
function setWorldStatus(text, mode) {
  const line = $('#worldLine'), label = $('#worldStatus');
  if (label) label.textContent = text;
  if (line) { line.classList.remove('is-live', 'is-local', 'is-warn'); if (mode) line.classList.add('is-' + mode); }
}
function sanitizeRules(raw) {
  if (!Array.isArray(raw) || raw.length > MAX_RULES) return null;
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') return null;
    const s = Number(r.s), n = Number(r.n), o = String(r.o), c = Number(r.c), t = Number(r.t);
    if (!Number.isInteger(s) || s < 0 || s > 3 || !Number.isInteger(n) || n < 0 || n > 3) return null;
    if (!OP_LABEL[o] || !Number.isFinite(c) || c < 0 || c > 8 || !Number.isInteger(t) || t < 0 || t > 3) return null;
    out.push({ s, n, o, c: Math.round(c), t });
  }
  return out;
}
function applySharedGating(on) {
  const ids = ['#runBtn', '#stepBtn', '#resetBtn', '#randomBtn', '#clearBtn', '#speedSel'];
  for (const sel of ids) { const el = $(sel); if (el) el.disabled = !!on; }
  $$('.presetChip').forEach(b => {
    b.disabled = !!on;
    if (on) b.title = '共享雪国中：雪律由所有来访者共同改写';
  });
  const sh = $('#sharedRuleHint'); if (sh) sh.hidden = !on;
  const share = $('#shareBtn'); if (share) share.textContent = on ? '复制雪国入口' : '复制这条世界的链接';
  const dh = $('.dockHint');
  if (dh) dh.textContent = on ? '共享雪国 · 按住拖动撒雪，所有人看到的是同一片雪原' : '按住拖动撒下粒子 · 暂停时画的是下一局的开局';
  if (on) {
    const rb = $('#runBtn'); if (rb) { rb.textContent = '运行中'; rb.classList.add('is-playing'); }
  }
}
function updateSharedUI() {
  if (!shared.online) {
    setWorldStatus('本地试演 · 共享雪国暂未接通', 'local');
    const rh = $('#runHint'); if (rh) rh.textContent = '世界正在生长';
    return;
  }
  const peopleText = shared.people > 1 ? `${shared.people} 人在看 · ` : '';
  if (shared.isLeader) {
    setWorldStatus(`共享雪国 · ${peopleText}你正执掌机芯`, 'live');
    const rh = $('#runHint'); if (rh) rh.textContent = '共享雪国 · 机芯正在所有人眼前转';
  } else {
    setWorldStatus(`共享雪国 · ${peopleText}与所有来访者看同一片雪`, 'live');
    const rh = $('#runHint'); if (rh) rh.textContent = '共享雪国 · 正在同步世界';
  }
}
function initCoreBridge() {
  if (shared.bridgeReady) return shared.bridgeReady;
  shared.bridgeReady = new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.hidden = true; iframe.tabIndex = -1; iframe.title = 'snow core bridge'; iframe.style.display = 'none';
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; window.removeEventListener('message', onMessage); reject(new Error('bridge timeout')); } }, 20000);
    function onMessage(ev) {
      if (!iframe.contentWindow || ev.source !== iframe.contentWindow) return;
      const d = ev.data || {};
      if (d.source !== 'snow-core-bridge') return;
      if (d.type === 'ready') {
        if (!settled) {
          settled = true; clearTimeout(timer); window.removeEventListener('message', onMessage);
          if (d.ok) { shared.bridge = true; shared.bridgeFrame = iframe; resolve(true); }
          else reject(new Error(d.error || 'bridge not ready'));
        }
        return;
      }
      if (d.id) {
        const waiter = shared.bridgePending.get(d.id); if (!waiter) return;
        shared.bridgePending.delete(d.id); clearTimeout(waiter.timer);
        if (d.ok) waiter.resolve(d.data); else waiter.reject(new Error(d.error || 'bridge rpc failed'));
      }
    }
    window.addEventListener('message', onMessage);
    iframe.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); window.removeEventListener('message', onMessage); reject(new Error('bridge iframe failed')); } };
    iframe.src = CORE_BRIDGE_SRC;
    document.body.appendChild(iframe);
  });
  return shared.bridgeReady;
}
async function sharedRpc(name, params) {
  if (shared.bridge) {
    if (!shared.bridgeFrame) throw new Error('shared bridge missing');
    return await new Promise((resolve, reject) => {
      const id = ++shared.bridgeSeq;
      const timer = setTimeout(() => { shared.bridgePending.delete(id); reject(new Error('bridge rpc timeout')); }, 12000);
      shared.bridgePending.set(id, { resolve, reject, timer });
      shared.bridgeFrame.contentWindow.postMessage({ source: 'snow-core-parent', type: 'rpc', id, name, params: params || {} }, '*');
    });
  }
  if (!shared.db) throw new Error('shared db missing');
  const res = await shared.db.rpc(name, params || {});
  if (res && res.error) throw res.error;
  let data = res ? res.data : null;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { /* keep string */ } }
  return data;
}
function sharedAdoptRules(serverRules) {
  const clean = sanitizeRules(serverRules);
  if (!clean) return false;
  if (shared.rulesEditUntil > performance.now()) return false;
  if (JSON.stringify(clean) === JSON.stringify(rules)) return false;
  rules = clean;
  renderRules();
  if (shared.online) applySharedGating(true);
  return true;
}
function sharedAdoptSnapshot(data) {
  if (!data || typeof data !== 'object' || typeof data.state !== 'string') return;
  const incoming = unpackStates(data.state);
  if (!incoming || incoming.length !== N) return;
  const old = state.slice();
  state.set(incoming);
  if (shared.online && !shared.isLeader && shared.optimisticUntil > performance.now()) {
    for (const pair of shared.optimistic) { const idx = pair[0], val = pair[1]; if (idx >= 0 && idx < N) state[idx] = val; }
  }
  let flips = 0; const changed = [];
  for (let i = 0; i < N; i++) {
    if (old[i] !== state[i]) {
      flips++;
      if (changed.length < 28) changed.push(i);
      glow[i] = state[i] ? 1 : 0.52;
      const sec = cellSector[i]; sectorEnergy[sec] = Math.min(1.5, sectorEnergy[sec] + 0.004);
    }
  }
  countNow(); generation = Number(data.generation) || 0; stateDirty = true; updateStats();
  if (flips) {
    globalEnergy = Math.min(1.5, globalEnergy + flips / N * 1.7);
    if (audio.on) audio.onTick(changed, flips);
  }
  if (data.rules) sharedAdoptRules(data.rules);
}
function sharedApplyStrokes(strokes) {
  if (!Array.isArray(strokes) || !strokes.length) return;
  let flips = 0; const changed = [];
  for (const cells of strokes) {
    if (!Array.isArray(cells)) continue;
    for (const pair of cells) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const idx = Number(pair[0]), st = Number(pair[1]);
      if (!Number.isInteger(idx) || idx < 0 || idx >= N || !Number.isInteger(st) || st < 0 || st > 3) continue;
      if (state[idx] === st) continue;
      state[idx] = st; glow[idx] = st ? 1 : 0.55; flips++;
      if (changed.length < 28) changed.push(idx);
      const sec = cellSector[idx]; sectorEnergy[sec] = Math.min(1.5, sectorEnergy[sec] + 0.004);
    }
  }
  if (flips) {
    countNow(); globalEnergy = Math.min(1.5, globalEnergy + flips / N * 1.5); stateDirty = true; glowDirty = true;
    updateStats(); if (audio.on) audio.onTick(changed, flips);
  }
}
function sharedOnRulesEdited() {
  if (!shared.online) return;
  shared.rulesEditUntil = performance.now() + 1200;
  clearTimeout(shared.rulesPushTimer);
  shared.rulesPushTimer = setTimeout(sharedPushRules, 360);
}
async function sharedPushRules() {
  if (!shared.online) return;
  const snapshot = rules.map(r => ({ s: r.s, n: r.n, o: r.o, c: r.c, t: r.t }));
  try {
    const res = await sharedRpc('snow_core_set_rules', { p_rules: snapshot });
    shared.rulesEditUntil = 0;
    if (res) { /* server-normalized; local already matches */ }
    updateSharedUI();
  } catch (e) {
    shared.rulesEditUntil = 0;
    console.warn('[snow-core] rules push failed', e);
    showToast('公共雪律没有写进去，再试一次。', 2800);
  }
}
function scheduleSharedStroke() {
  if (!shared.online || shared.isLeader) return;
  if (shared.strokeTimer) return;
  shared.strokeTimer = setTimeout(() => { shared.strokeTimer = 0; flushSharedStroke(); }, 180);
}
async function flushSharedStroke() {
  clearTimeout(shared.strokeTimer); shared.strokeTimer = 0;
  if (!shared.online || shared.isLeader || !shared.strokeCells.size) return;
  if (shared.flushBusy) { shared.flushAgain = true; return; }
  shared.flushBusy = true;
  try {
    while (shared.strokeCells.size) {
      const entries = Array.from(shared.strokeCells); shared.strokeCells.clear();
      for (let i = 0; i < entries.length; i += 450) {
        const cells = entries.slice(i, i + 450).map(pair => [pair[0], pair[1]]);
        await sharedRpc('snow_core_stroke_add', { p_cells: cells });
      }
    }
  } catch (e) { console.warn('[snow-core] stroke failed', e); }
  finally { shared.flushBusy = false; if (shared.flushAgain) { shared.flushAgain = false; flushSharedStroke(); } }
}
async function sharedLoop() {
  if (!shared.online) return;
  if (shared.busy) { shared.timer = setTimeout(sharedLoop, 80); return; }
  shared.busy = true;
  try {
    if (!shared.isLeader && shared.optimisticUntil && performance.now() > shared.optimisticUntil) {
      shared.optimistic.clear(); shared.optimisticUntil = 0;
    }
    if (shared.isLeader) {
      const res = await sharedRpc('snow_core_leader_sync', { p_client: shared.clientId, p_state: packStates(state), p_generation: generation });
      if (res) {
        if (res.is_leader) {
          if (res.strokes && res.strokes.length) sharedApplyStrokes(res.strokes);
          if (res.rules) sharedAdoptRules(res.rules);
          shared.errors = 0;
        } else {
          shared.isLeader = false; shared.optimistic.clear(); shared.strokeCells.clear(); shared.optimisticUntil = 0;
          sharedAdoptSnapshot(res); applySharedGating(true); updateSharedUI();
          showToast('机芯已交给另一位执掌者。', 2200);
        }
      }
    } else {
      const res = await sharedRpc('snow_core_state', {});
      if (res) {
        sharedAdoptSnapshot(res);
        const serverNow = Number(res.server_now) || Date.now();
        const seen = res.leader_seen ? new Date(res.leader_seen).getTime() : 0;
        if ((!res.leader || serverNow - seen > 4000) && Date.now() - shared.lastClaimTry > 1400) {
          shared.lastClaimTry = Date.now();
          const claim = await sharedRpc('snow_core_claim', { p_client: shared.clientId });
          if (claim) {
            sharedAdoptSnapshot(claim);
            if (claim.is_leader) {
              shared.isLeader = true; shared.errors = 0; shared.optimistic.clear(); shared.strokeCells.clear(); shared.optimisticUntil = 0;
              running = true; tickAcc = 0; lastTime = performance.now();
              applySharedGating(true); updateSharedUI();
              showToast('你接过了雪国机芯 · 现在由你执掌。', 2600);
            }
          }
        }
      }
    }
  } catch (e) {
    shared.errors += 1; console.warn('[snow-core] shared loop', e);
    if (shared.errors > 3) setWorldStatus('共享雪国连接不稳 · 正在重试…', 'warn');
  } finally { shared.busy = false; }
  if (shared.online) shared.timer = setTimeout(sharedLoop, shared.isLeader ? 90 : 160);
}
async function sharedUpdatePresence() {
  if (!shared.online) return;
  try {
    const n = await sharedRpc('snow_core_presence', { p_client: shared.clientId });
    if (Number.isFinite(Number(n))) { shared.people = Math.max(1, Number(n)); updateSharedUI(); }
  } catch (e) { /* presence is best-effort */ }
}
async function initShared() {
  const useBridge = /(^|\.)github\.io$/i.test(location.hostname) || /[?&]corebridge=1(?:&|$)/.test(location.search);
  if (useBridge) {
    await withTimeout(initCoreBridge(), 22000, 'shared bridge timeout');
  } else {
    if (!window.cloudbase) throw new Error('cloudbase sdk missing');
    const app = window.cloudbase.init({ env: CORE_ENV, region: CORE_REGION, accessKey: CORE_KEY });
    shared.app = app;
    await withTimeout(app.auth.signInAnonymously(), 15000, 'shared auth timeout');
    shared.db = app.rdb();
  }
  const claim = await sharedRpc('snow_core_claim', { p_client: shared.clientId });
  if (!claim || typeof claim.state !== 'string') throw new Error('shared world missing');
  shared.online = true; shared.isLeader = !!claim.is_leader;
  sharedAdoptSnapshot(claim);
  if (claim.rules) sharedAdoptRules(claim.rules);
  running = true; tickAcc = 0; lastTime = performance.now();
  applySharedGating(true); updateSharedUI(); fireShock();
  showToast(shared.isLeader
    ? '共享雪国已接通 · 你正执掌机芯。别人此刻看到的，就是你推演的同一片雪。'
    : '共享雪国已接通 · 你看到的是所有来访者共同推演的世界。', 3400);
  sharedUpdatePresence();
  if (!shared.presenceTimer) shared.presenceTimer = setInterval(sharedUpdatePresence, 5000);
  shared.timer = setTimeout(sharedLoop, 180);
}
function startShared() {
  if (shared.started) return;
  shared.started = true;
  setWorldStatus('正在接入共享雪国…', 'warn');
  withTimeout(initShared(), 26000, 'shared connect timeout').catch(err => {
    console.warn('[snow-core] shared unavailable, local mode', err);
    shared.online = false; applySharedGating(false); updateSharedUI();
    setWorldStatus('本地试演 · 共享雪国暂未接通', 'local');
  });
}

// ------------------------------------------------------------------ animation
let lastTime = performance.now();
let raf = 0;
function animate(now) {
  raf = requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
  const t = now / 1000;

  if (running && (!shared.online || shared.isLeader)) {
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

  // machine energies follow what the automaton just did
  for (let i = 0; i < 6; i++) {
    sectorEnergy[i] *= Math.exp(-dt * 2.5); if (sectorEnergy[i] < 0.002) sectorEnergy[i] = 0;
  }
  globalEnergy *= Math.exp(-dt * 2.15); if (globalEnergy < 0.002) globalEnergy = 0;
  updateMachine(dt, t);

  // a soft expansion ring whenever the machine is woken or a new law is loaded
  if (shockT > 0) {
    shockT = Math.max(0, shockT - dt * 0.62);
    const p = 1 - shockT;
    shockwave.visible = true;
    shockwave.scale.setScalar(1.2 + p * 25);
    shockwaveMat.opacity = shockT * shockT * 0.55;
  } else shockwave.visible = false;

  // camera: a slow orbit, plus a short wake-up pull-back on entry
  const sinceIntro = introStart ? (now - introStart) / 1000 : 99;
  const introE = Math.max(0, 1 - sinceIntro / 4.6); const ie = introE * introE;
  camera.position.x = baseShiftX + Math.sin(t * 0.05) * (0.34 - ie * 0.18);
  camera.position.y = 2.9 + ie * 1.05 + Math.sin(t * 0.043) * 0.08;
  camera.position.z = camDist + ie * 5.6 + Math.cos(t * 0.05) * 0.28;
  camera.lookAt(baseShiftX, 0.12 - ie * 0.1, -0.4);
  const scale = (window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 0.43;
  fieldMat.uniforms.uTime.value = t; bloomMat.uniforms.uTime.value = t;
  fieldMat.uniforms.uScale.value = scale; bloomMat.uniforms.uScale.value = scale;

  // snow
  const sp = snow.geo.attributes.position.array;
  for (let i = 0; i < snowCount; i++) {
    const meta = snow.meta[i];
    sp[i * 3] += (Math.sin(t * 0.3 + meta.ph) * 0.08 + meta.vx) * dt * 2.5;
    sp[i * 3 + 1] -= meta.vy * (1 + Math.min(1.2, globalEnergy) * 0.7) * dt;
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
    const isShared = shared.online;
    const url = isShared ? (location.origin + location.pathname) : shareLink();
    try { await navigator.clipboard.writeText(url); showToast(isShared ? '已复制雪国入口 · 别人打开就是同一片正在生长的雪原。' : '已复制 · 发给别人，他们打开的就是同一片雪原。', 2800); }
    catch (e) { showToast(isShared ? '复制地址栏即可进入同一片共享雪国。' : '链接已写进地址栏，复制地址栏即可分享。', 3200); }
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
    sharedOnRulesEdited();
  });
  $('#rulesList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'del') rules.splice(i, 1);
    else if (act === 'up' && i > 0) [rules[i - 1], rules[i]] = [rules[i], rules[i - 1]];
    else if (act === 'down' && i < rules.length - 1) [rules[i + 1], rules[i]] = [rules[i], rules[i + 1]];
    renderRules(); sharedOnRulesEdited();
  });
  $('#addRuleBtn').addEventListener('click', () => {
    if (rules.length >= MAX_RULES) { showToast('最多八条雪律；先删一条或改一条。', 2400); return; }
    rules.push({ s: 1, n: 2, o: 'ge', c: 1, t: 2 });
    renderRules(); sharedOnRulesEdited();
  });
  const soundBtn = $('#soundToggle');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    const on = audio.toggle();
    soundBtn.classList.toggle('is-on', on);
    soundBtn.textContent = on ? '声音 · 开' : '听机芯';
    soundBtn.setAttribute('aria-pressed', String(!!on));
    if (on) showToast('机芯醒了。你写下的雪律，现在会发声。', 2600);
  });
  $('#rulesToggle').addEventListener('click', () => {
    const open = app.classList.toggle('is-rules-open');
    updateRulesToggle(open);
  });
  $('#rulesClose').addEventListener('click', () => { app.classList.remove('is-rules-open'); updateRulesToggle(false); });
}
function updateRulesToggle(open) {
  const b = $('#rulesToggle'); if (b) { b.setAttribute('aria-expanded', String(!!open)); b.classList.toggle('is-on', !!open); b.textContent = open ? '收起雪律' : '雪律'; }
}
function boot() {
  bindUI(); resize(); updateBrushUI(); updateRunUI(); renderRules();
  let loaded = false;
  try { loaded = loadFromHash(); } catch (e) { loaded = false; }
  if (!loaded) { rules = cloneRules(PRESETS.grow.rules); randomizeSeed('snowflake'); }
  running = true; updateRunUI(); renderRules(); updateStats();
  app.classList.remove('is-rules-open'); updateRulesToggle(false);
  app.classList.remove('is-loading'); requestAnimationFrame(() => app.classList.add('is-ready'));
  introStart = performance.now();
  sectorEnergy.fill(0.7); globalEnergy = 0.9; fireShock();
  const bootEl = $('#boot'); if (bootEl) setTimeout(() => bootEl.classList.add('is-gone'), 500);
  requestAnimationFrame(animate);
  window.__coreDebug = {
    getState: () => ({ generation, running, speed, counts, rules: cloneRules(rules), shared: { online: shared.online, isLeader: shared.isLeader, clientId: shared.clientId, people: shared.people } }),
    tick: () => tickSim(),
    paint: (c, r, s) => { if (c >= 0 && c < COLS && r >= 0 && r < ROWS) { state[r * COLS + c] = s; if (!running) seedState[r * COLS + c] = s; stateDirty = true; countNow(); updateStats(); } }
  };
  startShared();
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
