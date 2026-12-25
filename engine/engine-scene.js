import * as THREE from '../assets/vendor/three.module.min.js';

const TAU = Math.PI * 2;
const CENTER_Y = 2.35;
const HUE = [
  [1.0, 0.78, 0.5],
  [0.52, 0.78, 1.0],
  [1.0, 0.6, 0.76]
];
const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.14, 'rgba(255,255,255,.9)');
  grad.addColorStop(0.36, 'rgba(255,255,255,.34)');
  grad.addColorStop(0.7, 'rgba(255,255,255,.07)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addCylinderBetween(a, b, radius, material, parent) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.0001) return null;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.72, len, 5, 1, true), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

export function createSnowEngineScene({ canvas, onLampClick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const mobile = () => window.innerWidth <= 900;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x04111b, 0.012);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 240);
  const glowTex = makeGlowTexture();
  // ---------- studio environment for real metal reflections ----------
  const envCanvas = document.createElement('canvas'); envCanvas.width = 1024; envCanvas.height = 512;
  {
    const g = envCanvas.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#3a6078'); bg.addColorStop(0.42, '#102b3c'); bg.addColorStop(1, '#02070c');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
    const warm = g.createRadialGradient(220, 160, 0, 220, 160, 260);
    warm.addColorStop(0, 'rgba(255,221,180,.88)'); warm.addColorStop(.34, 'rgba(205,220,230,.28)'); warm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = warm; g.fillRect(0, 0, 512, 512);
    const cool = g.createRadialGradient(790, 240, 0, 790, 240, 310);
    cool.addColorStop(0, 'rgba(130,220,255,.62)'); cool.addColorStop(.4, 'rgba(78,155,190,.2)'); cool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cool; g.fillRect(512, 0, 512, 512);
    g.fillStyle = 'rgba(215,240,255,.26)'; g.fillRect(0, 88, 1024, 22);
    g.fillStyle = 'rgba(255,220,175,.16)'; g.fillRect(0, 300, 1024, 10);
  }
  const envTex = new THREE.CanvasTexture(envCanvas);
  envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;
  envTex.dispose(); pmrem.dispose();
  const keyLight = new THREE.DirectionalLight(0xbfe7ff, 2.1); keyLight.position.set(-5, 9, 10); scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x3f7d9f, 0.85); fillLight.position.set(7, -3, 6); scene.add(fillLight);
  const warmLight = new THREE.PointLight(0xffd2a0, 26, 24, 2); warmLight.position.set(0, CENTER_Y, 4.6); scene.add(warmLight);


  const root = new THREE.Group();
  scene.add(root);

  // ---------- ground: a dark frozen lake with a light pool ----------
  const groundMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 q = vUv * 2.0 - 1.0;
        float r = length(q);
        vec3 col = mix(vec3(0.013, 0.032, 0.052), vec3(0.026, 0.067, 0.094), smoothstep(0.95, 0.0, r));
        float pool = exp(-r * r * 4.5);
        col += vec3(0.075, 0.125, 0.15) * pool;
        float wave = sin(q.x * 15.0 + uTime * 0.11) * sin(q.y * 9.0 - uTime * 0.08 + q.x * 2.0);
        col += vec3(0.02, 0.032, 0.038) * wave * pool;
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 96), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -4.7;
  scene.add(ground);

  // distant ice spires intentionally left out: the engine owns the skyline

  let seed = 41;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // ---------- stars ----------
  const starCount = 720;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 55 + rnd() * 60;
    const theta = rnd() * TAU;
    const phi = Math.acos(1 - rnd() * 1.7);
    starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    starPos[i * 3 + 1] = 10 + Math.cos(phi) * r * 0.55;
    starPos[i * 3 + 2] = -Math.abs(Math.sin(theta) * Math.sin(phi) * r) - 12;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ map: glowTex, color: 0xb8d9f1, size: 0.3, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // ---------- the snow engine itself ----------
  const machine = new THREE.Group();
  machine.position.set(0, CENTER_Y, 0);
  root.add(machine);

  const flake = new THREE.Group();
  machine.add(flake);

  const crystalMat = new THREE.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false });
  const crystalCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe6bd, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });

  const nodePoints = [];
  for (let a = 0; a < 6; a++) {
    const ang = a * Math.PI / 3;
    const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
    addCylinderBetween(dir.clone().multiplyScalar(0.48), dir.clone().multiplyScalar(4.35), 0.034, crystalMat, flake);
    const branchRs = [1.35, 2.35, 3.35];
    for (const br of branchRs) {
      const base = dir.clone().multiplyScalar(br);
      for (const side of [-1, 1]) {
        const ba = ang + side * Math.PI / 3;
        const bdir = new THREE.Vector3(Math.cos(ba), Math.sin(ba), 0);
        const blen = 1.18 - br * 0.064;
        const tip = base.clone().add(bdir.clone().multiplyScalar(blen));
        addCylinderBetween(base, tip, 0.022, crystalMat, flake);
        nodePoints.push({ p: tip, color: 0xd7f0ff, size: 0.22 + (a % 2) * 0.04 });
        // second-order twigs
        for (const ss of [-1, 1]) {
          const ta = ba + ss * Math.PI / 3;
          const tdir = new THREE.Vector3(Math.cos(ta), Math.sin(ta), 0);
          const tbase = base.clone().lerp(tip, 0.48);
          const ttip = tbase.clone().add(tdir.clone().multiplyScalar(0.38));
          addCylinderBetween(tbase, ttip, 0.014, crystalMat, flake);
        }
      }
    }
    nodePoints.push({ p: dir.clone().multiplyScalar(4.35), color: 0xffe2b8, size: 0.38 });
  }

  // hexagonal halo line outside the crystal's tips
  {
    const pts = [];
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; pts.push(new THREE.Vector3(Math.cos(a) * 4.35, Math.sin(a) * 4.35, 0)); }
    const lg = new THREE.BufferGeometry().setFromPoints(pts.concat([pts[0]]));
    const lm = new THREE.LineBasicMaterial({ color: 0x7eb4d0, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
    flake.add(new THREE.Line(lg, lm));
  }

  const nodes = new THREE.Group(); flake.add(nodes);
  const nodeSprites = [];
  for (const n of nodePoints) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: n.color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.copy(n.p); sp.scale.setScalar(n.size);
    sp.userData.phase = rnd() * TAU; sp.userData.base = n.size;
    nodes.add(sp); nodeSprites.push(sp);
  }

  // aurora-like soft halo behind the crystal
  const backHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2c8aa0, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
  backHalo.scale.setScalar(17); backHalo.position.z = -1.8; flake.add(backHalo);
  const backHalo2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb46e, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
  backHalo2.scale.setScalar(8); backHalo2.position.z = -1.2; flake.add(backHalo2);

  // orrery rings
  const ringDefs = [
    { r: 4.75, tube: 0.012, color: 0x94d4ec, op: 0.34, rot: [0.98, 0.16, 0.2], sp: 0.09 },
    { r: 5.25, tube: 0.010, color: 0xffca8a, op: 0.28, rot: [-0.62, 0.2, -0.24], sp: -0.07 },
    { r: 5.78, tube: 0.012, color: 0x8fc9e4, op: 0.26, rot: [1.34, -0.25, 0.4], sp: 0.055 }
  ];
  const ringMeshes = [];
  for (const d of ringDefs) {
    const rg = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 6, 180), new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: d.op, blending: THREE.AdditiveBlending, depthWrite: false }));
    rg.rotation.set(d.rot[0], d.rot[1], d.rot[2]);
    rg.userData.sp = d.sp;
    flake.add(rg); ringMeshes.push(rg);
    // little beads riding the ring
    for (let b = 0; b < 3; b++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: d.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      const ba = (b / 3) * TAU;
      sp.position.set(Math.cos(ba) * d.r, Math.sin(ba) * d.r, 0);
      sp.scale.setScalar(0.28); sp.userData.phase = b + d.r; nodes.add(sp);
    }
  }

  // central heart
  const hub = new THREE.Group(); machine.add(hub);
  const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xaedfff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreHalo.scale.setScalar(2.8); hub.add(coreHalo);
  const coreWarm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd69b, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreWarm.scale.setScalar(1.5); hub.add(coreWarm);
  const coreGem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: 0xfff4df, transparent: true, opacity: 0.95 }));
  hub.add(coreGem);
  const coreGem2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.64, 0), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, wireframe: true, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false }));
  hub.add(coreGem2);
  for (let i = 0; i < 3; i++) {
    const hr = new THREE.Mesh(new THREE.TorusGeometry(0.82 + i * 0.22, 0.009, 5, 64), new THREE.MeshBasicMaterial({ color: [0xffd9a4, 0x9ed8f4, 0xffb4c9][i], transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
    hr.rotation.set(i * 0.7, i * 0.4, i * 0.5);
    hub.add(hr); hr.userData.sp = 0.24 - i * 0.07; ringMeshes.push(hr);
  }

  // ---------- horological movement: skeleton watch heart ----------
  const movement = new THREE.Group();
  movement.position.z = 0.34;
  machine.add(movement);
  hub.visible = false;

  function makeDialTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d'); const cx = 512, cy = 512;
    const bg = g.createRadialGradient(cx, cy, 20, cx, cy, 512);
    bg.addColorStop(0, '#16384b'); bg.addColorStop(.42, '#0a2130'); bg.addColorStop(.82, '#04121d'); bg.addColorStop(1, '#02090f');
    g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, 512, 0, TAU); g.fill();
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(120,196,226,${0.035 + i * 0.001})`; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 96 + i * 14, 0, TAU); g.stroke(); }
    for (let i = 0; i < 144; i++) { const a = i / 144 * TAU; g.strokeStyle = 'rgba(130,200,225,.036)'; g.beginPath(); g.moveTo(cx + Math.cos(a) * 160, cy + Math.sin(a) * 160); g.lineTo(cx + Math.cos(a) * 445, cy + Math.sin(a) * 445); g.stroke(); }
    for (const rad of [494, 502, 509]) { g.strokeStyle = 'rgba(154,205,224,.35)'; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke(); }
    for (let i = 0; i < 120; i++) {
      const a = i / 120 * TAU, major = i % 10 === 0, r1 = major ? 466 : 480, r2 = 503;
      g.strokeStyle = major ? 'rgba(244,220,183,.8)' : 'rgba(158,216,238,.42)';
      g.lineWidth = major ? 2.4 : 1.1;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    }
    const arcs = [{ r: 445, c: 'rgba(255,208,143,.58)' }, { r: 425, c: 'rgba(143,212,242,.5)' }, { r: 405, c: 'rgba(255,169,196,.45)' }];
    for (const a of arcs) { g.strokeStyle = a.c; g.lineWidth = 1.6; g.beginPath(); g.arc(cx, cy, a.r, Math.PI * 0.75, Math.PI * 2.25); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = 'rgba(205,229,240,.52)';
    g.font = '600 18px Georgia, serif'; g.fillText('W I N T E R L A N D', cx, 84);
    g.font = '500 14px Georgia, serif'; g.fillText('S N O W   E N G I N E   ·   0 1 0 1', cx, 966);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  }
  const dialTex = makeDialTexture();
  const dialPlate = new THREE.Mesh(new THREE.CircleGeometry(3.15, 160), new THREE.MeshBasicMaterial({ map: dialTex }));
  movement.add(dialPlate);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb6c5cf, metalness: 0.96, roughness: 0.2, envMapIntensity: 1.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc7a165, metalness: 0.94, roughness: 0.27, envMapIntensity: 1.25 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1d2f3d, metalness: 0.86, roughness: 0.4, envMapIntensity: 1.0 });
  const bluedMat = new THREE.MeshStandardMaterial({ color: 0x3b70ad, metalness: 0.9, roughness: 0.2, envMapIntensity: 1.2 });
  const rubyMat = new THREE.MeshStandardMaterial({ color: 0xff3e70, emissive: 0x8c1238, emissiveIntensity: 0.6, metalness: 0.25, roughness: 0.16, envMapIntensity: 0.9 });
  const goldHandMat = new THREE.MeshStandardMaterial({ color: 0xe8bd7e, metalness: 0.95, roughness: 0.2, envMapIntensity: 1.3 });

  function gearGeometry(teeth, rPitch, thickness) {
    const toothH = Math.max(0.055, Math.min(0.17, rPitch * 0.16));
    const rRoot = rPitch - toothH * 0.5, rTip = rPitch + toothH * 0.5;
    const step = TAU / teeth;
    const shape = new THREE.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = i * step;
      const pts = [[rRoot, a], [rTip, a + step * 0.16], [rTip, a + step * 0.34], [rRoot, a + step * 0.5]];
      for (let k = 0; k < pts.length; k++) {
        const x = Math.cos(pts[k][1]) * pts[k][0], y = Math.sin(pts[k][1]) * pts[k][0];
        if (i === 0 && k === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
      }
    }
    shape.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, Math.min(0.11, rPitch * 0.12), 0, TAU, true); shape.holes.push(hole);
    if (rPitch > 0.65) {
      const holeR = rPitch * 0.155, orbit = rPitch * 0.56, n = 5;
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n + Math.PI / 6;
        const hp = new THREE.Path(); hp.absarc(Math.cos(a) * orbit, Math.sin(a) * orbit, holeR, 0, TAU, true); shape.holes.push(hp);
      }
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.008, bevelSegments: 2, curveSegments: 8 });
    geo.translate(0, 0, -thickness / 2);
    return geo;
  }
  function makeGear(teeth, rPitch, material, thickness = 0.06) {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(gearGeometry(teeth, rPitch, thickness), material); g.add(mesh);
    const arbor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20), steelMat); arbor.rotation.x = Math.PI / 2; g.add(arbor);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), rubyMat); jewel.position.z = 0.09; g.add(jewel);
    return g;
  }
  const barrel = makeGear(42, 1.302, brassMat, 0.07); barrel.position.set(-1.503, 0.868, 0.06); movement.add(barrel);
  const centerPinion = makeGear(14, 0.434, steelMat, 0.06); centerPinion.position.set(0, 0, 0.06); movement.add(centerPinion);
  const centerWheel = makeGear(36, 1.116, brassMat, 0.06); centerWheel.position.set(0, 0, 0.17); movement.add(centerWheel);
  const thirdPinion = makeGear(14, 0.434, steelMat, 0.06); thirdPinion.position.set(1.342, -0.775, 0.17); movement.add(thirdPinion);
  const thirdWheel = makeGear(30, 0.93, brassMat, 0.06); thirdWheel.position.set(1.342, -0.775, 0.27); movement.add(thirdWheel);
  const escapePinion = makeGear(12, 0.372, steelMat, 0.05); escapePinion.position.set(1.993, -1.903, 0.27); movement.add(escapePinion);
  const escapeWheel = makeGear(15, 0.465, steelMat, 0.045); escapeWheel.position.set(1.993, -1.903, 0.35); movement.add(escapeWheel);

  // mainspring visible in the barrel
  {
    const pts = [];
    for (let i = 0; i <= 120; i++) { const a = i / 120 * 4.7 * Math.PI; const rad = 0.2 + i / 120 * 0.92; pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0)); }
    const spring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffcf91, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
    spring.position.copy(barrel.position); spring.position.z = 0.11; movement.add(spring);
  }

  // balance wheel + hairspring
  const balance = new THREE.Group(); balance.position.set(-1.55, -1.38, 0.33); movement.add(balance);
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.026, 8, 64), steelMat); balance.add(ring);
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.024, 0.022), steelMat); sp.rotation.z = i * TAU / 3; balance.add(sp); }
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 16), rubyMat); hubCap.rotation.x = Math.PI / 2; balance.add(hubCap);
  }
  {
    const pts = [];
    for (let i = 0; i <= 160; i++) { const a = i / 160 * 3.5 * Math.PI; const rad = 0.11 + i / 160 * 0.42; pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0)); }
    const hair = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8dcbea, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    hair.position.copy(balance.position); hair.position.z = 0.285; movement.add(hair);
  }

  // bridges and jewel bearings
  function bridge(x1, y1, x2, y2, width, z) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, width, 0.045), darkMetal);
    bar.position.set((x1 + x2) / 2, (y1 + y2) / 2, z); bar.rotation.z = Math.atan2(dy, dx); movement.add(bar);
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.64, width * 0.64, 0.052, 20), darkMetal); cap.rotation.x = Math.PI / 2; cap.position.set(x, y, z + 0.018); movement.add(cap);
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), rubyMat); jewel.position.set(x, y, z + 0.06); movement.add(jewel);
    }
  }
  bridge(-2.72, 1.7, -1.503, 0.868, 0.085, 0.39);
  bridge(2.75, -0.05, 1.342, -0.775, 0.08, 0.39);
  bridge(2.72, -2.45, 1.993, -1.903, 0.075, 0.4);
  bridge(-2.48, -2.35, -1.55, -1.38, 0.078, 0.39);
  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.055, 24), steelMat); centerCap.rotation.x = Math.PI / 2; centerCap.position.z = 0.55; movement.add(centerCap);
  const centerJewel = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), rubyMat); centerJewel.position.z = 0.6; movement.add(centerJewel);

  // bezel ring + screws
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(3.14, 0.035, 8, 160), steelMat); bezel.position.z = 0.02; movement.add(bezel);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + Math.PI / 8;
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.035, 20), bluedMat);
    screw.rotation.x = Math.PI / 2; screw.position.set(Math.cos(a) * 2.97, Math.sin(a) * 2.97, 0.07); movement.add(screw);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.012), darkMetal); slot.position.set(Math.cos(a) * 2.97, Math.sin(a) * 2.97, 0.09); slot.rotation.z = a; movement.add(slot);
  }

  // three hands, read against the printed 270-degree scales
  function makeHand(length, material, z) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.2, -0.045); shape.lineTo(length - 0.18, -0.012); shape.lineTo(length, 0); shape.lineTo(length - 0.18, 0.012); shape.lineTo(-0.2, 0.045); shape.lineTo(-0.1, 0.085); shape.lineTo(-0.1, -0.085); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
    geo.translate(0, 0, -0.012);
    const g = new THREE.Group(); g.position.z = z; g.add(new THREE.Mesh(geo, material)); movement.add(g); return g;
  }
  const hands = [makeHand(2.78, goldHandMat, 0.45), makeHand(2.64, bluedMat, 0.49), makeHand(2.52, rubyMat, 0.53)];
  const movementState = { drive: 0, needles: [157.5, 131.25, 202.5], targets: [157.5, 131.25, 202.5], telemetry: { lamps: 5, laws: 8, signals: 1, people: 0 } };
  function setTelemetry(t) {
    const tt = t || {};
    const vals = [Number(tt.lamps) || 0, Number(tt.laws) || 0, Number(tt.signals) || 0];
    const maxes = [20, 24, 12];
    movementState.targets = vals.map((v, i) => 225 - Math.min(1, v / maxes[i]) * 270);
    movementState.telemetry = Object.assign({}, movementState.telemetry, tt);
  }
  setTelemetry({ lamps: 5, laws: 8, signals: 1 });

  // ---------- lamps ----------
  const lampsRoot = new THREE.Group(); root.add(lampsRoot);
  const lampObjs = new Map();
  let ownId = null;
  let currentMaxRadius = 5.75;
  let rootY = 0;
  const formation = { age: -1, dur: 5.4 };
  let cinematic = false;
  let cameraPreset = 'wide';
  const camPosCur = new THREE.Vector3(0, 2.9, 24);
  const camLookCur = new THREE.Vector3(0, 2.25, 0);
  function setCinematic(v) { cinematic = !!v; }
  function setCameraPreset(preset) { cameraPreset = ['wide', 'heart', 'arms', 'sky'].includes(preset) ? preset : 'wide'; }

  function lampPosition(index, isSeed, seedIndex, userIndex, userCount) {
    if (isSeed) {
      const ang = Math.PI / 4 + seedIndex * (TAU / 4);
      const r = 5.75;
      return new THREE.Vector3(Math.cos(ang) * r, CENTER_Y + Math.sin(ang) * r * 0.78, 0.35 + Math.sin(ang * 2) * 0.35);
    }
    const perRing = 12;
    const ring = Math.floor(userIndex / perRing);
    const slot = userIndex % perRing;
    const ang = 1.05 + slot * (TAU / perRing) + ring * 0.34;
    const r = 7.0 + ring * 1.15;
    currentMaxRadius = Math.max(currentMaxRadius, r);
    return new THREE.Vector3(Math.cos(ang) * r, CENTER_Y + Math.sin(ang) * r * 0.78, 0.35 + Math.sin(ang * 2) * 0.35);
  }

  function formationPosition(index) {
    const arm = index % 6;
    const slot = Math.floor(index / 6);
    const ang = arm * Math.PI / 3;
    const r = 4.95 + slot * 0.46;
    return new THREE.Vector3(Math.cos(ang) * r, CENTER_Y + Math.sin(ang) * r * 0.82, 0.72);
  }

  function makeLamp(lampId, hue, pos, data) {
    const g = new THREE.Group();
    g.position.copy(pos);
    lampsRoot.add(g);
    const h = HUE[Math.max(0, Math.min(2, Number(hue) || 0))];
    const color = new THREE.Color(h[0], h[1], h[2]);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(1.55);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff7e9, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.setScalar(0.46);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.41, 48), new THREE.MeshBasicMaterial({ color: 0xffe9c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.z = 0.04;
    g.add(halo, core, ring);
    const obj = { group: g, halo, core, ring, pos: pos.clone(), hue: Number(hue) || 0, data, phase: Math.random() * TAU, flare: 0, own: false };
    lampObjs.set(lampId, obj);
    return obj;
  }

  function setLamps(lamps, myId) {
    ownId = myId || null;
    const list = Array.isArray(lamps) ? lamps : [];
    const seeds = list.filter(l => l.is_seed);
    const users = list.filter(l => !l.is_seed);
    currentMaxRadius = 5.75;
    const seen = new Set();
    let fIndex = 0;
    seeds.forEach((l, i) => {
      const id = l.lamp_id;
      const pos = lampPosition(i, true, i, 0, users.length);
      const obj = lampObjs.get(id) || makeLamp(id, l.hue, pos, l);
      obj.data = l; obj.pos.copy(pos); obj.group.position.copy(pos);
      obj.formationPos = formationPosition(fIndex++);
      obj.hue = Number(l.hue) || 0;
      const c = HUE[Math.max(0, Math.min(2, obj.hue))];
      obj.halo.material.color.setRGB(c[0], c[1], c[2]);
      obj.own = false; obj.ring.material.opacity = 0;
      seen.add(id);
    });
    users.forEach((l, j) => {
      const id = l.lamp_id;
      if (id.startsWith('__')) return;
      const pos = lampPosition(0, false, 0, j, users.length);
      const obj = lampObjs.get(id) || makeLamp(id, l.hue, pos, l);
      obj.data = l; obj.pos.copy(pos); obj.group.position.copy(pos);
      obj.formationPos = formationPosition(fIndex++);
      obj.hue = Number(l.hue) || 0;
      const c = HUE[Math.max(0, Math.min(2, obj.hue))];
      obj.halo.material.color.setRGB(c[0], c[1], c[2]);
      obj.own = !!(ownId && id === ownId);
      obj.ring.material.opacity = obj.own ? 0.86 : 0;
      seen.add(id);
    });
    for (const [id, obj] of lampObjs) {
      if (!seen.has(id) && !id.startsWith('__')) {
        lampsRoot.remove(obj.group);
        obj.halo.material.dispose(); obj.core.material.dispose(); obj.ring.material.dispose();
        lampObjs.delete(id);
      }
    }
    fitCamera();
  }

  // ---------- effects ----------
  const fx = [];
  const snowFx = [];

  function ripple(pos, color, maxScale = 2.4, dur = 1.0, delay = 0) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 72), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.copy(pos); ring.position.z += 0.12;
    root.add(ring);
    fx.push({ kind: 'ripple', ring, age: -delay, dur, maxScale });
  }

  function spawnBeam(src, tgt, color) {
    const a = src.pos.clone().add(new THREE.Vector3(0, 0, 0.25));
    const b = tgt.pos.clone().add(new THREE.Vector3(0, 0, 0.25));
    const mid = a.clone().lerp(b, 0.5);
    const dist = a.distanceTo(b);
    mid.y += 0.55 + dist * 0.12;
    mid.z += 0.5;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(28);
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    lg.setDrawRange(0, 1);
    const lm = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(lg, lm); root.add(line);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    head.scale.setScalar(0.6); root.add(head);
    fx.push({ kind: 'beam', line, head, curve, pts: 28, age: 0, dur: 1.1, fade: 0.8 });
  }

  function spawnSnowBurst(pos, color) {
    const n = 46;
    const positions = new Float32Array(n * 3);
    const meta = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const r = 0.2 + Math.random() * 1.9;
      positions[i * 3] = pos.x + Math.cos(a) * r;
      positions[i * 3 + 1] = pos.y + 1.6 + Math.random() * 2.8;
      positions[i * 3 + 2] = pos.z + Math.sin(a) * r * 0.6;
      meta.push({ vy: -0.35 - Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.28, vz: (Math.random() - 0.5) * 0.14, ph: Math.random() * TAU, y0: positions[i * 3 + 1] });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ map: glowTex, color, size: 0.24, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const points = new THREE.Points(geo, mat); root.add(points);
    snowFx.push({ points, geo, mat, meta, age: 0, dur: 3.0 });
  }

  function pulseMachine() {
    const center = new THREE.Vector3(0, CENTER_Y, 0.2);
    ripple(center, 0xcbeaff, 16, 2.2, 0.0);
    ripple(center, 0xffd49a, 12, 2.0, 0.15);
    ripple(center, 0x9bcfe9, 8, 1.7, 0.28);
    machineState.pulse = 1;
  }

  function startFormation() {
    formation.age = 0;
    formation.dur = 5.4;
    machineState.boost = 1;
    machineState.spin = 1;
    machineState.pulse = 1;
    const center = new THREE.Vector3(0, CENTER_Y, 0.2);
    ripple(center, 0xd7efff, 18, 2.8, 0);
    ripple(center, 0xffd39a, 13, 2.4, 0.14);
    spawnSnowBurst(new THREE.Vector3(0, CENTER_Y + 2.4, 0), new THREE.Color(0.92, 0.96, 1.0));
  }

  function flareLamp(obj, amount = 1) {
    obj.flare = Math.min(2.4, Math.max(obj.flare, amount));
  }

  function triggerEvent(targetId, reactions) {
    const tgt = lampObjs.get(targetId);
    if (!tgt) return;
    machineState.boost = 1;
    machineState.spin = 1;
    flareLamp(tgt, 1.15);
    ripple(tgt.pos, new THREE.Color(HUE[tgt.hue][0], HUE[tgt.hue][1], HUE[tgt.hue][2]), 2.5, 1.25, 0);
    let pulseDone = false, gatherDone = false;
    for (const r of reactions || []) {
      const src = lampObjs.get(r.sourceId);
      if (!src) continue;
      const to = lampObjs.get(r.targetId || targetId) || tgt;
      const action = r.action;
      if (action === 'lean') {
        if (src === to) { flareLamp(src, 0.8); ripple(src.pos, 0xffe4bd, 1.5, 0.9, 0); }
        else spawnBeam(src, to, new THREE.Color(HUE[src.hue][0], HUE[src.hue][1], HUE[src.hue][2]));
      } else if (action === 'snow') {
        spawnSnowBurst(to.pos, new THREE.Color(0.9, 0.96, 1.0));
      } else if (action === 'brighten') {
        flareLamp(to, 1.9);
        ripple(to.pos, 0xffd59d, 3.3, 1.35, 0.06);
      } else if (action === 'pulse') {
        if (!pulseDone) { pulseMachine(); pulseDone = true; }
      } else if (action === 'gather') {
        if (!gatherDone) { startFormation(); gatherDone = true; }
      }
    }
  }

  function previewAction(sourceId, action) {
    const src = lampObjs.get(sourceId);
    if (!src) return false;
    if (action === 'gather') { startFormation(); return true; }
    // a real, visible ghost light that only exists locally for this rehearsal
    let ghost = lampObjs.get('__ghost');
    if (ghost) { lampsRoot.remove(ghost.group); lampObjs.delete('__ghost'); ghost = null; }
    const ang = -Math.PI / 2 + 0.72;
    const pos = new THREE.Vector3(Math.cos(ang) * 7.0, CENTER_Y + Math.sin(ang) * 7.0 * 0.78, 0.65);
    ghost = makeLamp('__ghost', 1, pos, { name: '风', rule: null, is_seed: false });
    ghost.halo.material.opacity = 0.45;
    ghost.halo.material.color.setRGB(0.82, 0.92, 1.0);
    ghost.core.material.opacity = 0.85;
    clearTimeout(previewAction.timer);
    previewAction.timer = setTimeout(() => {
      const g = lampObjs.get('__ghost');
      if (g) { lampsRoot.remove(g.group); lampObjs.delete('__ghost'); }
    }, 5200);
    machineState.boost = 0.7;
    flareLamp(src, 0.85);
    if (action === 'pulse') { pulseMachine(); return true; }
    if (action === 'lean') spawnBeam(src, ghost, new THREE.Color(0.86, 0.94, 1.0));
    else if (action === 'snow') spawnSnowBurst(ghost.pos, new THREE.Color(0.9, 0.96, 1.0));
    else if (action === 'brighten') { flareLamp(ghost, 1.8); ripple(ghost.pos, 0xffd59d, 3.0, 1.2, 0); }
    return true;
  }

  function playDirection(action) {
    if (!lampObjs.size) return false;
    const center = new THREE.Vector3(0, CENTER_Y, 0.2);
    if (action === 'pulse') { pulseMachine(); return true; }
    if (action === 'gather') { startFormation(); return true; }
    if (action === 'snow') {
      machineState.boost = Math.max(machineState.boost, 0.8);
      spawnSnowBurst(new THREE.Vector3(0, CENTER_Y + 2.2, 0.3), new THREE.Color(0.92, 0.96, 1.0));
      return true;
    }
    if (action === 'brighten') {
      machineState.boost = 1;
      ripple(center, 0xffd59d, 13, 2.2, 0);
      ripple(center, 0xd7efff, 9, 1.8, 0.12);
      return true;
    }
    if (action === 'lean') {
      machineState.boost = Math.max(machineState.boost, 0.7);
      const target = { pos: new THREE.Vector3(0, CENTER_Y, 0.7) };
      let n = 0;
      for (const [id, obj] of lampObjs) {
        if (id.startsWith('__')) continue;
        if (n++ >= 12) break;
        spawnBeam(obj, target, new THREE.Color(HUE[obj.hue][0], HUE[obj.hue][1], HUE[obj.hue][2]));
      }
      return true;
    }
    return false;
  }

  // ---------- camera / interaction ----------
  let camDist = 24;
  let camDistTarget = 24;
  let userZoom = 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  canvas.addEventListener('wheel', (e) => {
    if (cinematic) return;
    e.preventDefault();
    userZoom = Math.max(0.58, Math.min(1.35, userZoom * (e.deltaY > 0 ? 1.06 : 0.94)));
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (!cinematic) userZoom = 1; });

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile() ? 1.25 : 1.55));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitCamera(true);
  }

  function fitCamera(immediate) {
    const w = window.innerWidth, h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    const m = mobile();
    rootY = m ? 4.9 : 0;
    root.position.y = rootY;
    const needW = Math.max(14.4, currentMaxRadius * 2 + 1.8);
    const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const distW = (needW / 2) / (Math.tan(halfFov) * aspect);
    camDistTarget = Math.max(m ? 34 : 21.5, distW);
    if (immediate) { camDist = camDistTarget; camera.position.z = camDist; }
  }

  function findLampAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    let best = null, bestD = 42;
    const tmp = new THREE.Vector3();
    for (const [id, obj] of lampObjs) {
      if (id.startsWith('__')) continue;
      obj.group.getWorldPosition(tmp);
      tmp.project(camera);
      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = rect.left + (tmp.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-tmp.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < bestD) { bestD = d; best = obj; }
    }
    return best;
  }

  let pointerDown = null;
  canvas.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointerDown) return;
    const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    pointerDown = null;
    if (moved > 7) return;
    const hit = findLampAt(e.clientX, e.clientY);
    if (hit && typeof onLampClick === 'function') onLampClick(hit.data);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!mobile()) {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    }
    if (!pointerDown) canvas.style.cursor = findLampAt(e.clientX, e.clientY) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => { pointer.tx = 0; pointer.ty = 0; });
  window.addEventListener('resize', resize);

  // ---------- ambient snowfall ----------
  const snowCount = REDUCED ? 180 : (mobile() ? 340 : 560);
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  const snowMeta = [];
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 38;
    snowPos[i * 3 + 1] = -2 + Math.random() * 22;
    snowPos[i * 3 + 2] = -6 + Math.random() * 18;
    snowMeta.push({ vy: 0.3 + Math.random() * 0.55, ph: Math.random() * TAU, sway: 0.08 + Math.random() * 0.22 });
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({ map: glowTex, color: 0xd8edff, size: 0.16, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const snow = new THREE.Points(snowGeo, snowMat);
  scene.add(snow);

  // foreground bokeh
  const bokeh = [];
  for (let i = 0; i < (mobile() ? 8 : 16); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xcfe8ff, transparent: true, opacity: 0.06 + Math.random() * 0.08, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(0.7 + Math.random() * 2.2);
    s.position.set((Math.random() - 0.5) * 28, 1 + Math.random() * 14, 8 + Math.random() * 4);
    scene.add(s);
    bokeh.push({ sprite: s, y: s.position.y, vy: 0.07 + Math.random() * 0.1, ph: Math.random() * TAU });
  }

  // ---------- render loop ----------
  const clock = new THREE.Clock();
  let elapsed = 0;
  let raf = 0;
  const machineState = { boost: 0, spin: 0, pulse: 0 };
  const tmpV = new THREE.Vector3();

  function animate() {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    const t = elapsed;
    groundMat.uniforms.uTime.value = t;

    // camera parallax + distance settle
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    camDist += (camDistTarget - camDist) * Math.min(1, dt * 2.2);
    let dPosX = 0, dPosY = 2.9, dPosZ = camDist, dLookX = 0, dLookY = 2.25, dLookZ = 0;
    if (cinematic) {
      const cy = CENTER_Y + rootY;
      if (cameraPreset === 'heart') { dPosY = cy + 0.25; dPosZ = camDist * 0.56; dLookY = cy; }
      else if (cameraPreset === 'arms') { dPosY = cy + 0.8; dPosZ = camDist * 0.8; dLookY = cy + 0.25; }
      else if (cameraPreset === 'sky') { dPosY = cy - 0.15; dPosZ = camDist * 1.02; dLookY = cy + 2.5; }
      else { dPosY = cy + 1.0; dPosZ = camDist * 0.95; dLookY = cy + 0.15; }
      dPosX = pointer.x * 0.28; dPosY += pointer.y * 0.12;
    } else {
      dPosX = pointer.x * 0.55; dPosY = 2.9 + pointer.y * 0.35;
    }
    if (!cinematic) dPosZ *= userZoom;
    const kCam = 1 - Math.exp(-dt * 2.6);
    camPosCur.x += (dPosX - camPosCur.x) * kCam; camPosCur.y += (dPosY - camPosCur.y) * kCam; camPosCur.z += (dPosZ - camPosCur.z) * kCam;
    camLookCur.x += (dLookX - camLookCur.x) * kCam; camLookCur.y += (dLookY - camLookCur.y) * kCam; camLookCur.z += (dLookZ - camLookCur.z) * kCam;
    camera.position.copy(camPosCur);
    camera.lookAt(camLookCur);

    machineState.boost = Math.max(0, machineState.boost - dt * 0.75);
    machineState.spin = Math.max(0, machineState.spin - dt * 0.55);
    machineState.pulse = Math.max(0, machineState.pulse - dt * 1.2);
    let formationEnv = 0;
    if (formation.age >= 0) {
      formation.age += dt;
      const fk = Math.min(1, formation.age / formation.dur);
      const rise = Math.min(1, fk / 0.16);
      const fall = fk > 0.76 ? Math.max(0, (1 - fk) / 0.24) : 1;
      formationEnv = Math.min(rise, fall);
      formationEnv = formationEnv * formationEnv * (3 - 2 * formationEnv);
      if (fk >= 1) formation.age = -1;
    }
    const boost = machineState.boost;
    const pulse = machineState.pulse;

    flake.rotation.z += dt * (REDUCED ? 0.01 : 0.035 + machineState.spin * 0.16);
    hub.rotation.z += dt * 0.18;
    coreGem.rotation.y += dt * 0.55; coreGem.rotation.x += dt * 0.16;
    coreGem2.rotation.y -= dt * 0.3; coreGem2.rotation.x += dt * 0.22;
    coreHalo.material.opacity = 0.72 + boost * 0.24 + pulse * 0.1;
    coreHalo.scale.setScalar(2.7 + boost * 0.6 + pulse * 0.35);
    coreWarm.scale.setScalar(1.5 + boost * 0.4);
    backHalo.material.opacity = 0.24 + boost * 0.08;
    for (const rg of ringMeshes) {
      if (rg.userData.sp) {
        rg.rotation.z += dt * rg.userData.sp * (1 + machineState.spin * 1.6);
        rg.rotation.y += dt * rg.userData.sp * 0.27;
      }
    }
    // skeleton movement: exact gear-train ratios, balance, hands
    movementState.drive += dt * (0.28 + boost * 1.15 + pulse * 0.3 + machineState.spin * 0.24);
    const drive = movementState.drive;
    barrel.rotation.z = drive;
    const centerAngle = -drive * (42 / 14) + 0.037;
    centerPinion.rotation.z = centerAngle; centerWheel.rotation.z = centerAngle;
    const thirdAngle = -centerAngle * (36 / 14) + 0.037;
    thirdPinion.rotation.z = thirdAngle; thirdWheel.rotation.z = thirdAngle;
    const escapeAngle = -thirdAngle * (30 / 12) + 0.131;
    escapePinion.rotation.z = escapeAngle; escapeWheel.rotation.z = escapeAngle;
    balance.rotation.z = Math.sin(t * 5.1) * 1.75;
    for (let i = 0; i < hands.length; i++) {
      movementState.needles[i] += (movementState.targets[i] - movementState.needles[i]) * Math.min(1, dt * 2.6);
      hands[i].rotation.z = movementState.needles[i] * Math.PI / 180;
    }
    for (const sp of nodeSprites) {
      sp.scale.setScalar(sp.userData.base * (0.86 + 0.2 * Math.sin(t * 1.5 + sp.userData.phase)));
      sp.material.opacity = 0.5 + 0.24 * Math.sin(t * 1.1 + sp.userData.phase * 1.8);
    }

    // lamps
    for (const obj of lampObjs.values()) {
      obj.flare = Math.max(0, obj.flare - dt * 1.35);
      const f = obj.flare;
      const breathe = 1 + Math.sin(t * 0.85 + obj.phase) * 0.035;
      obj.halo.scale.setScalar((1.55 + f * 0.75) * breathe);
      obj.halo.material.opacity = Math.min(1, 0.58 + f * 0.3);
      obj.core.scale.setScalar(0.43 + f * 0.18);
      obj.core.material.opacity = Math.min(1, 0.86 + f * 0.14);
      if (formationEnv > 0 && obj.formationPos) {
        tmpV.copy(obj.pos).lerp(obj.formationPos, formationEnv);
        obj.group.position.set(tmpV.x, tmpV.y + Math.sin(t * 0.5 + obj.phase) * 0.055, tmpV.z);
      } else {
        obj.group.position.set(obj.pos.x, obj.pos.y + Math.sin(t * 0.5 + obj.phase) * 0.055, obj.pos.z);
      }
      if (obj.own) {
        obj.ring.scale.setScalar(1 + Math.sin(t * 1.6 + obj.phase) * 0.06 + f * 0.3);
        obj.ring.material.opacity = Math.min(1, 0.62 + 0.18 * Math.sin(t * 1.2 + obj.phase) + f * 0.25);
      }
    }

    // beams & ripples
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      if (e.kind === 'ripple') {
        e.age += dt;
        if (e.age < 0) { e.ring.material.opacity = 0; continue; }
        const k = Math.min(1, e.age / e.dur);
        const s = 0.3 + easeOutCubic(k) * e.maxScale;
        e.ring.scale.setScalar(s);
        e.ring.material.opacity = (1 - k) * 0.7 * Math.min(1, e.age * 8);
        if (k >= 1) { root.remove(e.ring); e.ring.geometry.dispose(); e.ring.material.dispose(); fx.splice(i, 1); }
      } else if (e.kind === 'beam') {
        e.age += dt;
        const k = Math.min(1, e.age / e.dur);
        const tt = easeInOutCubic(k);
        const p = e.curve.getPoint(tt);
        e.head.position.copy(p);
        e.head.material.opacity = k < 1 ? 0.95 : Math.max(0, 1 - (e.age - e.dur) / e.fade) * 0.6;
        e.head.scale.setScalar(k < 1 ? 0.42 + 0.22 * Math.sin(tt * Math.PI) : 0.5);
        e.line.geometry.setDrawRange(0, Math.max(2, Math.floor(tt * (e.pts - 1)) + 1));
        const fadeStart = e.dur;
        if (e.age > fadeStart) {
          const fk = Math.min(1, (e.age - fadeStart) / e.fade);
          e.line.material.opacity = (1 - fk) * 0.9;
          e.head.material.opacity = (1 - fk) * 0.6;
        }
        if (e.age > e.dur + e.fade) {
          root.remove(e.line); root.remove(e.head);
          e.line.geometry.dispose(); e.line.material.dispose(); e.head.material.dispose();
          fx.splice(i, 1);
        }
      }
    }

    // snow bursts
    for (let i = snowFx.length - 1; i >= 0; i--) {
      const s = snowFx[i];
      s.age += dt;
      const pos = s.geo.attributes.position.array;
      for (let j = 0; j < s.meta.length; j++) {
        const m = s.meta[j];
        pos[j * 3] += m.vx * dt + Math.sin(t * 1.3 + m.ph) * 0.12 * dt;
        pos[j * 3 + 1] += m.vy * dt;
        pos[j * 3 + 2] += m.vz * dt;
        m.vy -= 0.04 * dt;
      }
      s.geo.attributes.position.needsUpdate = true;
      const k = Math.min(1, s.age / s.dur);
      s.mat.opacity = (1 - Math.pow(k, 2.2)) * 0.9;
      if (k >= 1) { root.remove(s.points); s.geo.dispose(); s.mat.dispose(); snowFx.splice(i, 1); }
    }

    // ambient snow
    const sp = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      const m = snowMeta[i];
      sp[i * 3] += (Math.sin(t * 0.27 + m.ph) * m.sway + 0.08) * dt;
      sp[i * 3 + 1] -= m.vy * dt;
      sp[i * 3 + 2] += Math.sin(t * 0.19 + m.ph * 1.3) * 0.04 * dt;
      if (sp[i * 3 + 1] < -3) { sp[i * 3 + 1] = 19; sp[i * 3] = (Math.random() - 0.5) * 38; sp[i * 3 + 2] = -6 + Math.random() * 18; }
    }
    snowGeo.attributes.position.needsUpdate = true;
    snowMat.opacity = 0.46 + 0.06 * Math.sin(t * 0.5) + boost * 0.08;
    snowMat.size = 0.16 + pulse * 0.04;

    for (const b of bokeh) {
      b.sprite.position.y -= b.vy * dt;
      b.sprite.position.x += Math.sin(t * 0.16 + b.ph) * 0.05 * dt;
      if (b.sprite.position.y < -1) { b.sprite.position.y = 15; b.sprite.position.x = (Math.random() - 0.5) * 28; }
      b.sprite.material.opacity = 0.055 + 0.055 * (0.5 + 0.5 * Math.sin(t * 0.4 + b.ph));
    }
    starMat.opacity = 0.7 + 0.1 * Math.sin(t * 0.4);

    renderer.render(scene, camera);
  }

  resize();
  animate();

  return {
    setLamps,
    triggerEvent,
    previewAction,
    playDirection,
    setCinematic,
    setCameraPreset,
    setTelemetry,
    resize,
    dispose() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); renderer.dispose(); }
  };
}
