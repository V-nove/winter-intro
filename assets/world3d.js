// WINTERLAND — procedural 3D snow island (Three.js)
import * as THREE from './vendor/three.module.min.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

export function initWorld({ canvas, worldEl, pins, onReady, onEgg, onRadioToggle, onLanternTap }) {
  const smallScreen = window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pixelCap = Math.min(window.devicePixelRatio || 1, smallScreen ? 1.3 : 1.5);
  let contextLost = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelCap);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 260);
  const target = new THREE.Vector3(-1.6, 1.15, 0.2);


  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0x86b7dc, 0x091722, 0.36);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x24425c, 0.16);
  scene.add(ambient);
  const moonLight = new THREE.DirectionalLight(0xd7e9ff, 1.3);
  moonLight.position.set(-16, 26, 14);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(smallScreen ? 1024 : 2048, smallScreen ? 1024 : 2048);
  moonLight.shadow.camera.left = -22;
  moonLight.shadow.camera.right = 22;
  moonLight.shadow.camera.top = 20;
  moonLight.shadow.camera.bottom = -20;
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 80;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.03;
  scene.add(moonLight);
  const warmLights = [];
  [
    [-7.4, 2.6, 4.6, 0xffb96d, 18, 11],
    [7.3, 2.7, 2.2, 0xffb066, 21, 12],
    [-16.6, 2.2, 1.3, 0xffc680, 14, 9],
    [4.2, 2.0, -3.4, 0xffc98a, 12, 9],
    [-0.7, 2.0, 2.9, 0xffb877, 11, 8]
  ].forEach(([x, y, z, c, i, d]) => {
    const l = new THREE.PointLight(c, i, d, 2);
    l.position.set(x, y, z);
    scene.add(l); warmLights.push(l);
  });

  /* ---------- helpers ---------- */
  const matCache = new Map();
  function M(color, rough = 0.82, metal = 0.0, emissive = 0x000000, emissiveIntensity = 0) {
    const key = `${color}|${rough}|${metal}|${emissive}|${emissiveIntensity}`;
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity }));
    return matCache.get(key);
  }
  const glowMats = new Map();
  function glowMat(color, opacity = 0.7) {
    const key = `${color}|${opacity}`;
    if (!glowMats.has(key)) glowMats.set(key, new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    return glowMats.get(key);
  }
  function makeGlowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,236,200,1)');
    grd.addColorStop(0.28, 'rgba(255,205,140,.62)');
    grd.addColorStop(0.62, 'rgba(255,170,100,.18)');
    grd.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const glowTex = makeGlowTexture();
  function addGlow(parent, x, y, z, size, color = 0xffc27a, opacity = 0.7) {
    const s = new THREE.Sprite(glowMat(color, opacity));
    s.position.set(x, y, z); s.scale.set(size, size, 1); s.renderOrder = 3; parent.add(s); return s;
  }
  function addBox(parent, w, h, d, mat, x, y, z, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
  }
  function addCyl(parent, rt, rb, h, seg, mat, x, y, z, cast = true) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
  }
  function gableMesh(w, d, h, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, h); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    geo.translate(0, 0, -d / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  function barrelMesh(w, d, mat) {
    const r = w / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-r, 0); shape.lineTo(r, 0); shape.absarc(0, 0, r, 0, Math.PI, false); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 22 });
    geo.translate(0, 0, -d / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  const emitWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.0, 0.65), toneMapped: false });
  const emitSoft = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.12, 0.82), toneMapped: false });
  const frameMat = M(0xf4efe4, 0.8);
  const darkMat = M(0x1b2b35, 0.8);

  /* ---------- procedural textures ---------- */
  let _seed = 20270101;
  const rnd = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };
  function makeCanvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  // snow albedo + bump
  const snowCanvas = document.createElement('canvas'); snowCanvas.width = snowCanvas.height = 512;
  const snowBumpCanvas = document.createElement('canvas'); snowBumpCanvas.width = snowBumpCanvas.height = 512;
  {
    const sc = snowCanvas.getContext('2d'); const bc = snowBumpCanvas.getContext('2d');
    const sid = sc.createImageData(512, 512); const bid = bc.createImageData(512, 512);
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 512; x++) {
        const k = (y * 512 + x) * 4;
        const n = Math.sin(x * 0.045 + Math.sin(y * 0.021) * 2.0) * 0.5 + Math.sin(y * 0.061 + x * 0.012) * 0.5 + (rnd() - 0.5) * 0.6;
        const drift = Math.sin((x + y) * 0.018) * 0.4 + Math.sin((x - y) * 0.03) * 0.3;
        let v = 0.5 + n * 0.11 + drift * 0.08;
        if (rnd() > 0.9955) v += 0.32;
        const base = Math.max(0, Math.min(255, 214 + v * 38));
        sid.data[k] = base - 6; sid.data[k + 1] = base; sid.data[k + 2] = base + 5; sid.data[k + 3] = 255;
        const b = Math.max(0, Math.min(255, 128 + n * 50 + drift * 25));
        bid.data[k] = b; bid.data[k + 1] = b; bid.data[k + 2] = b; bid.data[k + 3] = 255;
      }
    }
    sc.putImageData(sid, 0, 0); bc.putImageData(bid, 0, 0);
  }
  const snowMap = new THREE.CanvasTexture(snowCanvas);
  snowMap.colorSpace = THREE.SRGBColorSpace; snowMap.wrapS = snowMap.wrapT = THREE.RepeatWrapping; snowMap.anisotropy = 4;
  const snowBump = new THREE.CanvasTexture(snowBumpCanvas);
  snowBump.wrapS = snowBump.wrapT = THREE.RepeatWrapping;

  // stone blocks
  const stoneMap = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4d5661'; ctx.fillRect(0, 0, w, h);
    const rowH = 26;
    for (let row = 0; row < Math.ceil(h / rowH); row++) {
      const y = row * rowH;
      const offset = (row % 2) * 24;
      for (let x = -offset; x < w; x += 48) {
        const shade = 52 + Math.floor(rnd() * 26);
        ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 16})`;
        ctx.fillRect(x + 2, y + 2, 44, rowH - 4);
        ctx.strokeStyle = 'rgba(20,28,36,.55)'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, 44, rowH - 4);
        for (let s = 0; s < 6; s++) {
          ctx.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.05})`;
          ctx.fillRect(x + 4 + rnd() * 40, y + 4 + rnd() * 20, 2 + rnd() * 5, 1 + rnd() * 2);
        }
      }
    }
    ctx.strokeStyle = 'rgba(15,22,30,.5)'; ctx.lineWidth = 2;
    for (let y = rowH; y < h; y += rowH) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  });
  // wood planks
  const woodMap = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7f5c42'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const shade = 112 + Math.floor(rnd() * 26);
      ctx.fillStyle = `rgb(${shade + 12},${shade - 12},${shade - 34})`;
      ctx.fillRect(x + 1, 0, 30, h);
      ctx.fillStyle = 'rgba(30,18,12,.55)'; ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = 'rgba(255,230,200,.08)'; ctx.fillRect(x + 3, 0, 1.5, h);
      for (let g = 0; g < 7; g++) {
        ctx.strokeStyle = `rgba(40,24,16,${0.12 + rnd() * 0.12})`; ctx.lineWidth = 1;
        const gx = x + 4 + rnd() * 24; ctx.beginPath(); ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + (rnd() - 0.5) * 8, h * 0.3, gx + (rnd() - 0.5) * 8, h * 0.7, gx + (rnd() - 0.5) * 4, h); ctx.stroke();
      }
    }
  });
  // warm window
  const windowTex = makeCanvasTex(128, 160, (ctx, w, h) => {
    ctx.fillStyle = '#3a2b22'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 10, 0, h - 10);
    g.addColorStop(0, '#fff0c4'); g.addColorStop(0.55, '#ffd68c'); g.addColorStop(1, '#f2ab5c');
    ctx.fillStyle = g; ctx.fillRect(10, 10, w - 20, h - 20);
    const rg = ctx.createRadialGradient(w * 0.42, h * 0.4, 2, w * 0.42, h * 0.4, 60);
    rg.addColorStop(0, 'rgba(255,255,242,.9)'); rg.addColorStop(1, 'rgba(255,235,180,0)');
    ctx.fillStyle = rg; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#3a2b22'; ctx.fillRect(w / 2 - 4, 10, 8, h - 20); ctx.fillRect(10, h / 2 - 4, w - 20, 8);
    ctx.fillStyle = 'rgba(120,70,40,.35)'; ctx.fillRect(10, 10, 8, h - 20); ctx.fillRect(w - 18, 10, 8, h - 20);
  });

  // tiny winter artwork for gallery frames
  const artTex = makeCanvasTex(256, 160, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d3a53'); sky.addColorStop(0.6, '#6f9cb8'); sky.addColorStop(1, '#d8e6ee');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,244,220,.92)'; ctx.beginPath(); ctx.arc(190, 40, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dfeaf1'; ctx.beginPath(); ctx.moveTo(0, 128); ctx.quadraticCurveTo(55, 78, 108, 122); ctx.quadraticCurveTo(160, 66, 256, 120); ctx.lineTo(256, 160); ctx.lineTo(0, 160); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7fbfe'; ctx.beginPath(); ctx.moveTo(0, 142); ctx.quadraticCurveTo(66, 104, 132, 138); ctx.quadraticCurveTo(190, 110, 256, 142); ctx.lineTo(256, 160); ctx.lineTo(0, 160); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b5a58'; ctx.beginPath(); ctx.moveTo(40, 142); ctx.lineTo(52, 112); ctx.lineTo(64, 142); ctx.closePath(); ctx.fill();
  });
  const artMat = new THREE.MeshBasicMaterial({ map: artTex, toneMapped: false });

  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneMap, bumpScale: 0.14, roughness: 0.94, metalness: 0.02 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodMap, bumpMap: woodMap, bumpScale: 0.1, roughness: 0.88 });
  const woodWallMat = new THREE.MeshStandardMaterial({ map: woodMap, color: 0xd4bca2, bumpMap: woodMap, bumpScale: 0.14, roughness: 0.86 });
  const woodTrimMat = new THREE.MeshStandardMaterial({ map: woodMap, color: 0xf0e4d4, roughness: 0.8 });
  const snowMat = new THREE.MeshStandardMaterial({ map: snowMap, bumpMap: snowBump, bumpScale: 0.35, roughness: 0.72 });
  const snowRoofMat = snowMat;
  const windowMat = new THREE.MeshBasicMaterial({ map: windowTex, color: new THREE.Color(1.18, 1.05, 0.86), toneMapped: false });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xc5e3f4, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88 });
  const trimLightMat = M(0xf1e8da, 0.78);
  const shutterMat = M(0x3e5f6c, 0.8);
  const roofWoodMat = M(0x4a382c, 0.86);

  /* ---------- terrain functions ---------- */
  const NOISE = (x, z) => 0.5 + 0.5 * Math.sin(x * 1.7 + 0.4) * Math.cos(z * 1.9 - 0.3);
  function mainMask(x, z) {
    const dx = (x - 2.5) / 12.9, dz = (z + 0.3) / 8.8;
    const ang = Math.atan2(dz, dx);
    const w = 1 + 0.10 * Math.sin(ang * 3 + 0.5) + 0.06 * Math.sin(ang * 5 + 1.6) + 0.035 * Math.cos(ang * 7 + 0.2);
    return 1 - Math.hypot(dx, dz) / w;
  }
  function mainHeight(x, z, m) {
    let h = Math.min(1, m / 0.17) * 0.55 + m * 0.55;
    h += 1.15 * Math.exp(-((x - 11.0) ** 2 + (z + 3.2) ** 2) / 22) * Math.min(1, m * 3);
    h += 0.45 * Math.exp(-((x - 4.2) ** 2 + (z + 4.4) ** 2) / 18) * Math.min(1, m * 3);
    h += 0.32 * Math.exp(-((x + 6.4) ** 2 + (z - 3.8) ** 2) / 20) * Math.min(1, m * 3);
    h += 0.08 * Math.sin(x * 1.5 + 0.3) * Math.cos(z * 1.7 + 1.1) * Math.min(1, m * 2.5);
    return h;
  }
  function isletMask(x, z) {
    const dx = (x + 16.3) / 3.35, dz = (z - 1.15) / 2.7;
    const ang = Math.atan2(dz, dx);
    const w = 1 + 0.08 * Math.sin(ang * 3 + 1.0) + 0.05 * Math.cos(ang * 5);
    return 1 - Math.hypot(dx, dz) / w;
  }
  function isletHeight(x, z, m) {
    return Math.min(1, m / 0.2) * 0.5 + m * 0.35 + 0.18 * Math.exp(-((x + 16.3) ** 2 + (z - 1.15) ** 2) / 4) * m;
  }
  function terrainY(x, z) {
    const m = mainMask(x, z);
    if (m > 0) return mainHeight(x, z, m);
    const m2 = isletMask(x, z);
    if (m2 > 0) return isletHeight(x, z, m2);
    return 0;
  }

  /* ---------- terrain mesh ---------- */
  const snowA = new THREE.Color('#c8dfee');
  const snowB = new THREE.Color('#f7fbff');
  const sandC = new THREE.Color('#c8b8a0');
  const rockC = new THREE.Color('#465a69');
  const tmpC = new THREE.Color();
  function buildTerrain(maskFn, heightFn, bounds, segX, segZ) {
    const nx = segX + 1, nz = segZ + 1;
    const pos = new Float32Array(nx * nz * 3);
    const col = new Float32Array(nx * nz * 3);
    const uv = new Float32Array(nx * nz * 2);
    const ys = new Float32Array(nx * nz);
    const masks = new Float32Array(nx * nz);
    const indices = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = bounds.minX + (bounds.maxX - bounds.minX) * (i / segX);
        const z = bounds.minZ + (bounds.maxZ - bounds.minZ) * (j / segZ);
        const m = maskFn(x, z);
        masks[j * nx + i] = m;
        const y = m > 0 ? heightFn(x, z, m) : -1.4;
        const k = j * nx + i;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        ys[k] = y;
        uv[k * 2] = x * 0.24; uv[k * 2 + 1] = z * 0.24;
        if (m <= 0.01) tmpC.copy(rockC).multiplyScalar(0.8);
        else if (m < 0.055) tmpC.copy(rockC);
        else if (m < 0.135) tmpC.copy(rockC).lerp(sandC, (m - 0.055) / 0.08);
        else if (m < 0.25) tmpC.copy(sandC).lerp(snowA, (m - 0.135) / 0.115);
        else {
          const n = Math.min(1, Math.max(0, 0.5 + 0.5 * Math.sin(x * 0.9 + 0.5) * Math.cos(z * 1.1 + 0.4) + 0.22 * Math.sin(x * 2.3 + z * 1.7)));
          tmpC.copy(snowA).lerp(snowB, 0.35 + 0.6 * n);
        }
        col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
      }
    }
    // exposed rock on steep slopes
    const cellX = (bounds.maxX - bounds.minX) / segX, cellZ = (bounds.maxZ - bounds.minZ) / segZ;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (masks[k] <= 0.06) continue;
        const il = Math.max(0, i - 1), ir = Math.min(nx - 1, i + 1);
        const jl = Math.max(0, j - 1), jr = Math.min(nz - 1, j + 1);
        const slope = Math.hypot((ys[j * nx + ir] - ys[j * nx + il]) / (2 * cellX), (ys[jr * nx + i] - ys[jl * nx + i]) / (2 * cellZ));
        const t = Math.min(0.55, Math.max(0, (slope - 0.55) / 1.7));
        if (t > 0) {
          tmpC.copy(rockC).multiplyScalar(0.85);
          tmpC.r = col[k * 3] + (tmpC.r - col[k * 3]) * t;
          tmpC.g = col[k * 3 + 1] + (tmpC.g - col[k * 3 + 1]) * t;
          tmpC.b = col[k * 3 + 2] + (tmpC.b - col[k * 3 + 2]) * t;
          col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
        }
      }
    }
    for (let j = 0; j < segZ; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        if (masks[a] <= 0.004 && masks[b] <= 0.004 && masks[c] <= 0.004 && masks[d] <= 0.004) continue;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: snowMap, bumpMap: snowBump, bumpScale: 0.4, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }
  scene.add(buildTerrain(mainMask, mainHeight, { minX: -11.5, maxX: 17, minZ: -10.2, maxZ: 9.6 }, 150, 110));
  scene.add(buildTerrain(isletMask, isletHeight, { minX: -20.2, maxX: -12.2, minZ: -2.2, maxZ: 4.6 }, 52, 44));

  /* ---------- shoreline foam ---------- */
  const foamRings = [];
  function addFoamRing(maskFn, cx, cz, rx, rz, segments = 170) {
    const pos = [], idx = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      let lo = 0.2, hi = 1.45;
      for (let it = 0; it < 15; it++) {
        const mid = (lo + hi) / 2;
        if (maskFn(cx + ca * rx * mid, cz + sa * rz * mid) > 0) lo = mid; else hi = mid;
      }
      const k = (lo + hi) / 2;
      for (const off of [0.006, 0.015]) {
        const kk = k + off;
        pos.push(cx + ca * rx * kk, 0.015, cz + sa * rz * kk);
      }
      if (i < segments) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0xb9d9e6, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 1; scene.add(mesh); foamRings.push(mesh);
  }
  addFoamRing(mainMask, 2.5, -0.3, 12.9, 8.8);
  addFoamRing(isletMask, -16.3, 1.15, 3.35, 2.7, 90);

  /* ---------- water ---------- */
  const waterUniforms = { uTime: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } };
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: waterUniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uTint; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float d = length(p);
        float fade = smoothstep(0.99, 0.5, d);
        float waves = 0.5 + 0.5 * sin(p.x * 13.0 + uTime * 0.45 + sin(p.y * 7.0 + uTime * 0.2));
        float ripple = 0.5 + 0.5 * sin(d * 26.0 - uTime * 1.0);
        vec3 deep = vec3(0.012, 0.060, 0.098);
        vec3 shallow = vec3(0.055, 0.205, 0.275);
        vec3 col = mix(deep, shallow, waves * 0.55 + (1.0 - d) * 0.35);
        col += vec3(0.28, 0.48, 0.54) * ripple * 0.035 * fade;
        col *= uTint;
        gl_FragColor = vec4(col, fade * 0.93);
      }`
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(84, 58), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(-1.2, -0.02, 0); scene.add(water);

  /* ---------- shared site coordinates ---------- */
  const SITES = [
    { x: -16.7, z: 0.9, my: 2.0 },
    { x: -7.4, z: 4.2, my: 2.75 },
    { x: -3.6, z: 0.3, my: 1.85 },
    { x: 4.2, z: -4.2, my: 1.9 },
    { x: 1.2, z: 4.6, my: 1.2 },
    { x: 7.3, z: 1.6, my: 2.15 },
    { x: 11.1, z: -3.2, my: 2.8 },
    { x: -0.7, z: 2.1, my: 1.85 }
  ];
  const nearSite = (x, z, r) => SITES.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < r * r);
  let treeGroup = null, snowmanGroup = null, stageGroup = null, lighthouseGroup = null, windmillGroup = null;
    const meteorPool = [];
  let nextMeteorAt = 4.5;
  let iceRadio = null;
  let lanternGlow = 0;
  let treeLight = null;
  let treeBoost = 0, snowmanBoost = 0, stageBoost = 0, lighthouseBoost = 0, windmillBoost = 0;
  const bursts = [];

  /* ---------- bridge ---------- */
  (() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-10.1, 0.7, 1.15), new THREE.Vector3(-11.2, 1.25, 1.18),
      new THREE.Vector3(-12.3, 1.2, 1.2), new THREE.Vector3(-13.25, 0.85, 1.22)
    ]);
    const deck = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.32, 8, false), M(0x9c8064, 0.9));
    deck.scale.y = 0.32; deck.position.y = 0.52; deck.castShadow = true; deck.receiveShadow = true; scene.add(deck);
    [-0.34, 0.34].forEach((dz) => {
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.035, 5, false), M(0x6f5845, 0.9));
      rail.position.set(0, 0.92, dz); scene.add(rail);
      for (let t = 0.1; t <= 0.92; t += 0.18) {
        const p = curve.getPoint(t);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 5), M(0x6f5845, 0.9));
        post.position.set(p.x, 0.55, 1.19 + dz); scene.add(post);
      }
    });
  })();

  /* ---------- houses ---------- */
  function addHouseWindow(g, wx, wy, wz, ww, wh, shutters) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), windowMat);
    glass.position.set(wx, wy, wz + 0.012); g.add(glass);
    const fr = 0.03;
    addBox(g, ww + fr * 2, fr, 0.05, trimLightMat, wx, wy + wh / 2 + fr / 2, wz, false);
    addBox(g, ww + fr * 2, fr, 0.05, trimLightMat, wx, wy - wh / 2 - fr / 2, wz, false);
    addBox(g, fr, wh, 0.05, trimLightMat, wx - ww / 2 - fr / 2, wy, wz, false);
    addBox(g, fr, wh, 0.05, trimLightMat, wx + ww / 2 + fr / 2, wy, wz, false);
    addBox(g, ww + fr * 3, fr * 0.9, 0.075, trimLightMat, wx, wy - wh / 2 - fr * 1.5, wz + 0.025, false);
    addBox(g, 0.018, wh, 0.035, M(0x4a3023, 0.8), wx, wy, wz + 0.018, false);
    addBox(g, ww, 0.018, 0.035, M(0x4a3023, 0.8), wx, wy, wz + 0.018, false);
    if (shutters) {
      addBox(g, ww * 0.32, wh * 1.03, 0.045, shutterMat, wx - ww / 2 - ww * 0.24 - fr, wy, wz + 0.01, false);
      addBox(g, ww * 0.32, wh * 1.03, 0.045, shutterMat, wx + ww / 2 + ww * 0.24 + fr, wy, wz + 0.01, false);
    }
    addGlow(g, wx, wy, wz + 0.34, Math.min(1.7, ww * 3.4 + 0.55), 0xffc27a, 0.55);
  }

  function makeHouse({ x, z, rot = 0, w = 1.6, h = 0.95, d = 1.25, body = 0xd9e3ea, roof = 0x3f7d77, roofH = 0.7, glow = 1.7, windows = 1, door = 0x3a2a22, wood = false, porch = false, chimney = false, shutters = true, dormer = false }) {
    const g = new THREE.Group();
    g.position.set(x, terrainY(x, z) - 0.04, z); g.rotation.y = rot;
    addBox(g, w * 1.18, 0.34, d * 1.18, stoneMat, 0, 0.02, 0);
    addBox(g, w * 1.08, 0.14, d * 1.08, stoneMat, 0, 0.24, 0);
    const base = 0.32;
    addBox(g, 0.44, 0.11, 0.22, stoneMat, -w * 0.24, 0.1, d / 2 + 0.22, false);
    addBox(g, 0.36, 0.1, 0.2, stoneMat, -w * 0.24, 0.2, d / 2 + 0.14, false);
    const wallMat = wood ? woodWallMat : M(body, 0.86);
    addBox(g, w, h, d, wallMat, 0, base + h / 2, 0);
    [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach(([qx, qz]) => addBox(g, 0.075, h + 0.02, 0.075, trimLightMat, qx, base + h / 2, qz, false));
    addBox(g, w * 1.04, 0.06, d * 1.04, roofWoodMat, 0, base + h - 0.02, 0, false);
    const rg = gableMesh(w * 1.2, d * 1.2, roofH, M(roof, 0.8)); rg.position.y = base + h + 0.02; g.add(rg);
    const sg = gableMesh(w * 1.09, d * 1.1, roofH * 0.87, snowMat); sg.position.y = base + h + 0.075; g.add(sg);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, d * 1.22, 8), M(0xe3edf4, 0.72));
    ridge.rotation.x = Math.PI / 2; ridge.position.set(0, base + h + roofH * 0.87 + 0.08, 0); ridge.castShadow = true; g.add(ridge);
    for (let i = 0; i < 7; i++) {
      const ix = -w * 0.48 + (i / 6) * w * 0.96;
      const len = 0.12 + ((i * 37) % 5) * 0.035;
      const ice = new THREE.Mesh(new THREE.ConeGeometry(0.025, len, 5), iceMat);
      ice.position.set(ix, base + h - 0.02 - len / 2, d / 2 * 1.1 + 0.015); ice.rotation.x = Math.PI; g.add(ice);
    }
    // door
    addBox(g, w * 0.22, h * 0.5, 0.05, woodMat, -w * 0.24, base + h * 0.25, d / 2 + 0.025, false);
    addBox(g, w * 0.27, h * 0.04, 0.06, trimLightMat, -w * 0.24, base + h * 0.51, d / 2 + 0.03, false);
    addBox(g, w * 0.04, h * 0.5, 0.06, trimLightMat, -w * 0.24 - w * 0.135, base + h * 0.25, d / 2 + 0.03, false);
    addBox(g, w * 0.04, h * 0.5, 0.06, trimLightMat, -w * 0.24 + w * 0.135, base + h * 0.25, d / 2 + 0.03, false);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), M(0xd8b67a, 0.3, 0.8)); knob.position.set(-w * 0.24 + w * 0.07, base + h * 0.24, d / 2 + 0.065); g.add(knob);
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.1, h * 0.13), windowMat); doorGlass.position.set(-w * 0.24, base + h * 0.36, d / 2 + 0.055); g.add(doorGlass);
    // windows
    const winW = w * 0.19, winH = h * 0.3;
    for (let i = 0; i < windows; i++) {
      const wx = windows === 1 ? w * 0.22 : (i === 0 ? -w * 0.05 : w * 0.27);
      addHouseWindow(g, wx, base + h * 0.56, d / 2 + 0.035, winW, winH, shutters);
    }
    // porch
    if (porch) {
      const pW = w * 0.92, pD = 0.42;
      addBox(g, pW, 0.08, pD, woodMat, 0, 0.23, d / 2 + pD / 2, false);
      const pr = addBox(g, pW * 1.04, 0.06, pD * 1.12, snowMat, 0, base + h * 0.86, d / 2 + pD / 2, false); pr.rotation.x = -0.1;
      [-pW / 2 + 0.07, pW / 2 - 0.07].forEach((px) => addCyl(g, 0.032, 0.042, h * 0.82, 6, woodTrimMat, px, base + h * 0.42, d / 2 + pD - 0.04));
      for (let i = 0; i < 5; i++) {
        const qx = -pW / 2 + (i / 4) * pW;
        if (Math.abs(qx + w * 0.24) < 0.26) continue;
        addCyl(g, 0.016, 0.02, 0.3, 5, woodTrimMat, qx, 0.55, d / 2 + pD - 0.04, false);
      }
      addBox(g, pW * 0.9, 0.03, 0.03, woodTrimMat, 0, 0.7, d / 2 + pD - 0.04, false);
      addGlow(g, -w * 0.02, base + h * 0.72, d / 2 + pD * 0.62, 1.25, 0xffc27a, 0.5);
    }
    // dormer
    if (dormer) {
      const dg = new THREE.Group(); dg.position.set(w * 0.08, base + h + roofH * 0.42, d * 0.24); g.add(dg);
      addBox(dg, 0.46, 0.32, 0.3, M(body, 0.86), 0, 0.16, 0);
      const dr = gableMesh(0.56, 0.36, 0.26, M(roof, 0.8)); dr.position.y = 0.32; dg.add(dr);
      const ds = gableMesh(0.52, 0.38, 0.23, snowMat); ds.position.y = 0.36; dg.add(ds);
      const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), windowMat); dw.position.set(0, 0.17, 0.155); dg.add(dw);
      addGlow(dg, 0, 0.17, 0.4, 0.9, 0xffc27a, 0.5);
    }
    // chimney
    if (chimney) {
      addBox(g, 0.26, roofH * 0.95 + 0.42, 0.26, stoneMat, -w * 0.27, base + h + roofH * 0.55, -d * 0.12);
      addBox(g, 0.34, 0.09, 0.34, M(0xeaf3f9, 0.7), -w * 0.27, base + h + roofH * 1.03 + 0.21, -d * 0.12, false);
      const smokeMat = new THREE.MeshBasicMaterial({ color: 0xdfe9f0, transparent: true, opacity: 0.25, depthWrite: false });
      [[0.02, 0.32, 0, 0.13], [0.1, 0.58, 0.05, 0.19], [0.22, 0.9, 0.1, 0.25]].forEach(([dx, dy, dz, r]) => {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), smokeMat);
        s.position.set(-w * 0.27 + dx, base + h + roofH * 1.05 + 0.3 + dy, -d * 0.12 + dz); g.add(s);
      });
    }
    addGlow(g, 0, base + h * 0.5, d / 2 + 0.55, glow * 2.2, 0xffb96d, 0.32);
    scene.add(g);
    return g;
  }

  function addRadialWindow(parent, radius, angle, y, ww, wh, withShutters = false) {
    const g = new THREE.Group();
    g.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    g.rotation.y = angle; parent.add(g);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), windowMat); glass.position.z = 0.015; g.add(glass);
    const fr = 0.035;
    addBox(g, ww + fr * 2, fr, 0.05, trimLightMat, 0, wh / 2 + fr / 2, 0.02, false);
    addBox(g, ww + fr * 2, fr, 0.05, trimLightMat, 0, -wh / 2 - fr / 2, 0.02, false);
    addBox(g, fr, wh, 0.05, trimLightMat, -ww / 2 - fr / 2, 0, 0.02, false);
    addBox(g, fr, wh, 0.05, trimLightMat, ww / 2 + fr / 2, 0, 0.02, false);
    addBox(g, ww + fr * 3, 0.035, 0.075, trimLightMat, 0, -wh / 2 - fr * 1.5, 0.045, false);
    addBox(g, 0.018, wh, 0.03, M(0x4a3023, 0.8), 0, 0, 0.03, false);
    addBox(g, ww, 0.018, 0.03, M(0x4a3023, 0.8), 0, 0, 0.03, false);
    if (withShutters) {
      addBox(g, ww * 0.3, wh * 1.02, 0.045, shutterMat, -ww / 2 - ww * 0.24 - fr, 0, 0.02, false);
      addBox(g, ww * 0.3, wh * 1.02, 0.045, shutterMat, ww / 2 + ww * 0.24 + fr, 0, 0.02, false);
    }
    addGlow(g, 0, 0, 0.36, Math.min(1.6, ww * 3.3 + 0.5), 0xffc27a, 0.55);
    return g;
  }

  /* 0 — harbor cottage */
  (() => {
    const x = -16.95, z = 0.55;
    const g = new THREE.Group(); g.position.set(x, terrainY(x, z) - 0.04, z); g.rotation.y = 0.12; scene.add(g);
    addBox(g, 2.0, 0.26, 1.62, stoneMat, 0, 0.02, 0);
    const base = 0.25, w = 1.62, h = 0.98, d = 1.32;
    addBox(g, w, h, d, woodWallMat, 0, base + h / 2, 0);
    addBox(g, w * 1.02, 0.14, d * 1.02, M(0x4b7f95, 0.82), 0, base + 0.1, 0, false);
    addBox(g, w * 1.02, 0.06, d * 1.02, trimLightMat, 0, base + h - 0.03, 0, false);
    addBox(g, 0.42, h * 0.74, 0.05, M(0x31596d, 0.8), -w * 0.27, base + h * 0.37, d / 2 + 0.03, false);
    addBox(g, 0.5, 0.05, 0.06, trimLightMat, -w * 0.27, base + h * 0.74 + 0.02, d / 2 + 0.035, false);
    addBox(g, 0.05, h * 0.74, 0.06, trimLightMat, -w * 0.27 - 0.23, base + h * 0.37, d / 2 + 0.035, false);
    addBox(g, 0.05, h * 0.74, 0.06, trimLightMat, -w * 0.27 + 0.23, base + h * 0.37, d / 2 + 0.035, false);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M(0xd8b67a, 0.3, 0.8)); knob.position.set(-w * 0.27 + 0.13, base + h * 0.36, d / 2 + 0.065); g.add(knob);
    const porthole = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 22), trimLightMat); porthole.position.set(w * 0.27, base + h * 0.55, d / 2 + 0.035); g.add(porthole);
    const pglass = new THREE.Mesh(new THREE.CircleGeometry(0.18, 22), windowMat); pglass.position.set(w * 0.27, base + h * 0.55, d / 2 + 0.04); g.add(pglass);
    addGlow(g, w * 0.27, base + h * 0.55, d / 2 + 0.36, 1.4, 0xffc27a, 0.55);
    const lifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.052, 8, 20), M(0xf4efe4, 0.7)); lifeRing.position.set(w * 0.06, base + h * 0.42, d / 2 + 0.05); g.add(lifeRing);
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.055, 6, 8, Math.PI / 2), M(0xc67c86, 0.7));
      seg.position.copy(lifeRing.position); seg.rotation.z = i * Math.PI / 2 + 0.4; g.add(seg);
    }
    const roof = barrelMesh(w * 1.14, d * 1.14, M(0xc67c86, 0.8)); roof.position.y = base + h; g.add(roof);
    const snowRoof = barrelMesh(w * 1.02, d * 1.05, snowMat); snowRoof.position.y = base + h + 0.055; snowRoof.scale.y = 0.98; g.add(snowRoof);
    addCyl(g, 0.055, 0.065, 0.55, 8, M(0x3d4b55, 0.7, 0.3), -0.35, base + h + 0.78, -0.2);
    addCyl(g, 0.085, 0.085, 0.05, 10, M(0x3d4b55, 0.7, 0.3), -0.35, base + h + 1.07, -0.2, false);
    addGlow(g, -0.35, base + h + 1.08, -0.2, 0.7, 0xffc27a, 0.35);
    addCyl(g, 0.022, 0.03, 1.35, 6, M(0x6e5846, 0.9), 0.5, base + h + 1.0, -0.25);
    const flagShape = new THREE.Shape(); flagShape.moveTo(0, 0); flagShape.lineTo(0.5, -0.12); flagShape.lineTo(0, -0.26); flagShape.closePath();
    const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshStandardMaterial({ color: 0xc67c86, roughness: 0.8, side: THREE.DoubleSide }));
    flag.position.set(0.53, base + h + 1.62, -0.25); g.add(flag);
    const flag2 = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshStandardMaterial({ color: 0x3f7d77, roughness: 0.8, side: THREE.DoubleSide }));
    flag2.position.set(0.53, base + h + 1.32, -0.25); flag2.scale.set(0.8, 0.8, 0.8); g.add(flag2);
    addBox(g, 0.06, 0.16, 0.06, emitSoft, -w * 0.05, base + h * 0.68, d / 2 + 0.07, false);
    addGlow(g, -w * 0.05, base + h * 0.68, d / 2 + 0.25, 1.0, 0xffc680, 0.6);
    addGlow(g, 0, base + h * 0.5, d / 2 + 0.55, 2.6, 0xffb96d, 0.28);
  })();
  // dock
  (() => {
    const dock = new THREE.Group(); scene.add(dock);
    addBox(dock, 0.7, 0.08, 2.7, M(0xa58768, 0.9), -17.25, 0.35, 4.15);
    for (let z = 3.0; z <= 5.4; z += 0.8) {
      addCyl(dock, 0.045, 0.06, 0.62, 6, M(0x6e5846, 0.9), -17.62, 0.1, z, false);
      addCyl(dock, 0.045, 0.06, 0.62, 6, M(0x6e5846, 0.9), -16.88, 0.1, z, false);
    }
    addCyl(dock, 0.035, 0.045, 0.85, 6, M(0x6e5846, 0.9), -17.62, 0.7, 5.4, false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), emitSoft); bulb.position.set(-17.62, 1.14, 5.4); dock.add(bulb);
    addGlow(dock, -17.62, 1.14, 5.4, 1.6, 0xffc680, 0.7);
  })();
  const boat = new THREE.Group();
  {
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 10), M(0x8f6a4a, 0.8));
    hull.scale.set(0.52, 0.36, 1.35); hull.position.y = 0.1; hull.castShadow = true; boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.25, 6), M(0x6c5544, 0.9)); mast.position.set(0, 0.75, 0.15); boat.add(mast);
    const sailShape = new THREE.Shape(); sailShape.moveTo(0, 0); sailShape.lineTo(0.7, 0); sailShape.lineTo(0, 0.95); sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshStandardMaterial({ color: 0xf1f7fb, roughness: 0.8, side: THREE.DoubleSide }));
    sail.position.set(0.02, 0.72, 0.12); sail.rotation.y = 0.15; boat.add(sail);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), emitSoft); bulb.position.set(-0.18, 0.45, 0.4); boat.add(bulb);
    addGlow(boat, -0.18, 0.5, 0.4, 1.1, 0xffc680, 0.65);
    boat.position.set(-19.2, 0.02, 4.3); boat.rotation.y = 0.5; scene.add(boat);
  }

  /* 1 — stage pavilion */
  (() => {
    const x = -7.4, z = 4.2, y = terrainY(x, z) - 0.05;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = 0.15; scene.add(g); stageGroup = g;
    addCyl(g, 2.06, 2.14, 0.16, 32, stoneMat, 0, 0.07, 0);
    addCyl(g, 1.9, 2.0, 0.22, 32, M(0x8b6a52, 0.85), 0, 0.2, 0);
    addCyl(g, 1.55, 1.55, 0.05, 32, M(0x4f3d30, 0.7, 0, 0x22160b, 0.5), 0, 0.34, 0);
    addBox(g, 1.3, 0.1, 0.34, stoneMat, 0, 0.03, 2.25, false);
    addBox(g, 1.0, 0.1, 0.28, stoneMat, 0, 0.12, 2.1, false);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.26;
      const cx = Math.cos(a) * 1.58, cz = Math.sin(a) * 1.58;
      addCyl(g, 0.055, 0.075, 1.7, 8, M(0xf0e5cf, 0.75), cx, 1.19, cz);
      addCyl(g, 0.085, 0.085, 0.07, 8, trimLightMat, cx, 2.04, cz, false);
      addCyl(g, 0.09, 0.095, 0.07, 8, trimLightMat, cx, 0.38, cz, false);
    }
    const canopyGeo = new THREE.SphereGeometry(1.96, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf3dfb9, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide, emissive: 0x4a3418, emissiveIntensity: 0.3 });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat); canopy.scale.y = 0.56; canopy.position.y = 2.02; canopy.castShadow = true; g.add(canopy);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.93, 0.06, 8, 40), M(0xc67c86, 0.7)); rim.rotation.x = Math.PI / 2; rim.position.y = 2.03; g.add(rim);
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.955, 0.026, 5, 34, Math.PI), M(0xd9b987, 0.55, 0.15));
      rib.position.y = 2.02; rib.scale.y = 0.56; rib.rotation.y = (i / 8) * Math.PI; g.add(rib);
    }
    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.3, 24), snowMat); snowCap.position.y = 3.14; snowCap.castShadow = true; g.add(snowCap);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), emitWarm); finial.position.y = 3.42; finial.scale.set(1, 1.6, 0.5); g.add(finial);
    addGlow(g, 0, 3.4, 0, 1.4, 0xffd58a, 0.75);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), emitSoft);
      b.position.set(Math.cos(a) * 1.93, 1.98, Math.sin(a) * 1.93); g.add(b);
    }
    // velvet backdrop with pleats
    const curtain = addBox(g, 2.65, 1.4, 0.08, M(0x7e3b4c, 0.95), 0, 1.07, -0.74, false);
    for (let i = -5; i <= 5; i++) addBox(g, 0.07, 1.36, 0.1, M(i % 2 === 0 ? 0x8c4558 : 0x6c3140, 0.95), i * 0.23, 1.07, -0.71, false);
    addBox(g, 2.78, 0.085, 0.14, M(0xd8b67a, 0.5, 0.3), 0, 1.78, -0.72, false);
    // hanging lantern
    addCyl(g, 0.012, 0.012, 0.8, 4, M(0x3b3128, 0.8), 0, 2.3, 0, false);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), emitSoft); lantern.position.y = 1.92; g.add(lantern);
    addGlow(g, 0, 1.92, 0, 2.2, 0xffcc86, 0.55);
    addGlow(g, 0, 1.15, 0, 5.2, 0xffbf7a, 0.38);
    // a few tiny audience stones / seats in front
    for (let i = -2; i <= 2; i++) {
      addCyl(g, 0.14, 0.16, 0.18, 8, M(0x6a7f8c, 0.9), i * 0.62, 0.04, 2.35 + Math.abs(i) * 0.08, false);
    }
    // Christmas roof lights + front wreath with red ribbon
    const xRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.27, 0.23), toneMapped: false });
    const xGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.2, 0.6), toneMapped: false });
    const xGold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.05, 0.48), toneMapped: false });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const em = i % 3 === 0 ? xRed : (i % 3 === 1 ? xGreen : xGold);
      const bx = Math.cos(a) * 1.98, bz = Math.sin(a) * 1.98;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 5), em);
      b.position.set(bx, 2.11, bz); g.add(b);
      if (i % 6 === 0) addGlow(g, bx, 2.11, bz, 0.72, i % 3 === 0 ? 0xff6658 : 0xffd58a, 0.52);
    }
  })();

  /* 2 — record shop (round listening kiosk) */
  (() => {
    const x = -3.6, z = 0.3;
    const g = new THREE.Group(); g.position.set(x, terrainY(x, z) - 0.03, z); g.rotation.y = 0.1; scene.add(g);
    addCyl(g, 1.12, 1.22, 0.24, 30, stoneMat, 0, 0.02, 0);
    const base = 0.28;
    addCyl(g, 1.0, 1.06, 1.15, 30, M(0xdce6ed, 0.86), 0, base + 0.575, 0);
    addCyl(g, 1.01, 1.01, 0.12, 30, roofWoodMat, 0, base + 0.06, 0, false);
    addCyl(g, 1.01, 1.01, 0.07, 30, trimLightMat, 0, base + 1.1, 0, false);
    for (let i = 0; i < 9; i++) {
      const a = -1.35 + i * (2.7 / 8);
      addCyl(g, 0.035, 0.04, 1.02, 6, trimLightMat, Math.sin(a) * 1.01, base + 0.6, Math.cos(a) * 1.01, false);
    }
    const dgroup = new THREE.Group(); const da = -0.98;
    dgroup.position.set(Math.sin(da) * 1.02, 0, Math.cos(da) * 1.02); dgroup.rotation.y = da; g.add(dgroup);
    addBox(dgroup, 0.38, 0.74, 0.06, woodMat, 0, base + 0.38, 0, false);
    addBox(dgroup, 0.46, 0.05, 0.065, trimLightMat, 0, base + 0.76, 0, false);
    const knob2 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M(0xd8b67a, 0.3, 0.8)); knob2.position.set(0.11, base + 0.37, 0.055); dgroup.add(knob2);
    addGlow(dgroup, 0, base + 0.4, 0.25, 0.9, 0xffc680, 0.5);
    [-0.48, -0.05, 0.38, 0.81].forEach((a) => addRadialWindow(g, 1.015, a, base + 0.62, 0.32, 0.46, false));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.34, 30), M(0x3f6f70, 0.8)); roof.position.y = base + 1.32; roof.castShadow = true; g.add(roof);
    const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(1.13, 0.28, 30), snowMat); snowRoof.position.y = base + 1.36; g.add(snowRoof);
    // giant rooftop vinyl
    const vg = new THREE.Group(); vg.position.set(0.05, base + 1.52, 0.05); vg.rotation.x = Math.PI / 2 - 0.28; vg.rotation.z = 0.15; g.add(vg);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 44), M(0x121d24, 0.42, 0.25)); vg.add(disc);
    [0.19, 0.33, 0.47, 0.56].forEach((r) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 5, 40), M(0x2f3e47, 0.5, 0.2)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; vg.add(ring);
    });
    const label2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.075, 24), M(0xf1dfc0, 0.7)); label2.position.y = 0.002; vg.add(label2);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), M(0x996b4f, 0.6)); vg.add(spindle);
    addCyl(g, 0.05, 0.06, 0.12, 8, M(0xd8b67a, 0.35, 0.5), 0.85, base + 1.55, 0.45);
    const arm = addBox(g, 0.55, 0.04, 0.05, M(0xd8b67a, 0.35, 0.5), 0.6, base + 1.72, 0.5, false); arm.rotation.z = -0.2; arm.rotation.y = -0.25;
    addBox(g, 0.42, 0.3, 0.04, frameMat, 0.08, base + 0.98, 1.045, false);
    addBox(g, 0.3, 0.035, 0.05, M(0x2f5166, 0.8), 0.08, base + 1.03, 1.065, false);
    addBox(g, 0.22, 0.035, 0.05, M(0x2f5166, 0.8), 0.08, base + 0.95, 1.065, false);
    addGlow(g, 0.08, base + 0.98, 1.24, 1.0, 0xffd9a0, 0.45);
    addGlow(g, 0.05, base + 1.95, 0.2, 1.6, 0xffd9a0, 0.28);
    // Christmas roof lights + wreath on the door
    const rRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.27, 0.23), toneMapped: false });
    const rGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.2, 0.6), toneMapped: false });
    const rGold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.05, 0.48), toneMapped: false });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const em = i % 3 === 0 ? rRed : (i % 3 === 1 ? rGreen : rGold);
      const bx = Math.cos(a) * 1.04, bz = Math.sin(a) * 1.04;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), em);
      b.position.set(bx, base + 1.24, bz); g.add(b);
      if (i % 6 === 0) addGlow(g, bx, base + 1.24, bz, 0.66, i % 3 === 0 ? 0xff6658 : 0xffd58a, 0.48);
    }
    const doorWreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.042, 6, 14), M(0x1e5a42, 0.85));
    doorWreath.position.set(0, base + 0.42, 0.075); dgroup.add(doorWreath);
    [-1, 1].forEach((d) => {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), M(0xc92f36, 0.55));
      lobe.scale.set(1.5, 0.8, 0.4); lobe.position.set(d * 0.055, base + 0.58, 0.09); lobe.rotation.z = d * 0.35; dgroup.add(lobe);
    });
  })();

  /* 3 — photo gallery (glass atelier) */
  (() => {
    const x = 4.2, z = -4.2;
    const g = new THREE.Group(); g.position.set(x, terrainY(x, z) - 0.03, z); g.rotation.y = -0.08; scene.add(g);
    addBox(g, 2.25, 0.22, 1.7, stoneMat, 0, 0.02, 0);
    const base = 0.22, w = 2.05, h = 1.16, d = 1.35;
    addBox(g, w, h, d, M(0xe9eff2, 0.86), 0, base + h / 2, 0);
    addBox(g, 0.22, h * 0.95, 0.06, woodMat, w / 2 - 0.17, base + h * 0.475, d / 2 + 0.025, false);
    addBox(g, w * 1.16, 0.1, d * 1.16, M(0x3d4f5c, 0.82), 0, base + h + 0.05, 0);
    addBox(g, w * 1.16, 0.05, d * 1.16, snowMat, 0, base + h + 0.14, 0, false);
    addBox(g, w * 0.55, 0.035, 0.38, M(0x9fc9dc, 0.3, 0.1, 0x2a4453, 0.4), 0.12, base + h + 0.185, -0.18, false);
    addBox(g, 0.44, h * 0.8, 0.05, M(0x2a4c5c, 0.8), -w * 0.34, base + h * 0.4, d / 2 + 0.03, false);
    addBox(g, 0.52, 0.05, 0.06, trimLightMat, -w * 0.34, base + h * 0.8 + 0.02, d / 2 + 0.035, false);
    addBox(g, 0.05, h * 0.8, 0.06, trimLightMat, -w * 0.34 - 0.245, base + h * 0.4, d / 2 + 0.035, false);
    addBox(g, 0.05, h * 0.8, 0.06, trimLightMat, -w * 0.34 + 0.245, base + h * 0.4, d / 2 + 0.035, false);
    const knob3 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M(0xd8b67a, 0.3, 0.8)); knob3.position.set(-w * 0.34 + 0.14, base + h * 0.38, d / 2 + 0.065); g.add(knob3);
    const wx = 0.09, wy = base + h * 0.58, ww = 1.18, wh = 0.62, wz = d / 2 + 0.025;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), windowMat); glass.position.set(wx, wy, wz + 0.012); g.add(glass);
    addBox(g, ww + 0.12, 0.06, 0.06, trimLightMat, wx, wy + wh / 2 + 0.03, wz + 0.02, false);
    addBox(g, ww + 0.12, 0.06, 0.06, trimLightMat, wx, wy - wh / 2 - 0.03, wz + 0.02, false);
    [-ww / 2, -ww / 6, ww / 6, ww / 2].forEach((fx) => addBox(g, 0.04, wh + 0.06, 0.05, trimLightMat, wx + fx, wy, wz + 0.02, false));
    addBox(g, ww + 0.08, 0.045, 0.05, trimLightMat, wx, wy + 0.03, wz + 0.02, false);
    addBox(g, ww + 0.18, 0.05, 0.09, trimLightMat, wx, wy - wh / 2 - 0.075, wz + 0.03, false);
    [-0.36, -0.01, 0.34].forEach((ax, i) => {
      addBox(g, 0.28, 0.34, 0.035, frameMat, wx + ax, wy + 0.02, wz + 0.055, false);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), i === 1 ? windowMat : artMat); art.position.set(wx + ax, wy + 0.02, wz + 0.078); g.add(art);
    });
    addGlow(g, wx, wy, wz + 0.5, 2.4, 0xffc680, 0.4);
    const fg = new THREE.Group(); fg.position.set(0.28, base + h + 0.17, -0.05); fg.rotation.set(-0.1, 0.22, 0.03); g.add(fg);
    addBox(fg, 1.18, 0.82, 0.07, frameMat, 0, 0.44, 0, true);
    const art2 = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.58), artMat); art2.position.set(0, 0.44, 0.04); fg.add(art2);
    addBox(fg, 1.24, 0.05, 0.07, trimLightMat, 0, 0.03, 0, false);
    addBox(fg, 0.05, 0.86, 0.07, trimLightMat, -0.6, 0.44, 0, false);
    addBox(fg, 0.05, 0.86, 0.07, trimLightMat, 0.6, 0.44, 0, false);
    addBox(fg, 1.24, 0.05, 0.07, trimLightMat, 0, 0.85, 0, false);
    addGlow(fg, 0, 0.44, 0.35, 1.3, 0xffd9a0, 0.3);
    const awn = addBox(g, ww + 0.22, 0.05, 0.3, M(0x3f7d77, 0.8), wx, wy + wh / 2 + 0.22, d / 2 + 0.18, false); awn.rotation.x = -0.18;
    addBox(g, 1.2, 0.1, 0.3, stoneMat, -0.1, 0.04, d / 2 + 0.24, false);
    const standing = addBox(g, 0.42, 0.55, 0.04, frameMat, 1.15, 0.6, 0.8, true); standing.rotation.y = -0.35;
    const ps = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), artMat); ps.position.set(1.12, 0.6, 0.825); ps.rotation.y = -0.35; g.add(ps);
    addGlow(g, 0, base + 0.5, d / 2 + 0.6, 2.8, 0xffc680, 0.28);
  })();

  /* 4 — snow trail */
  (() => {
    const pts2 = [[-1.0, 3.15], [-0.3, 4.0], [0.6, 4.8], [1.7, 5.35], [2.9, 6.1]];
    const pts = pts2.map(([x, z]) => new THREE.Vector3(x, terrainY(x, z) + 0.1, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const N = 48, pos = [], idx = [], uv = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N; const p = curve.getPoint(t); const tan = curve.getTangent(t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (let s = -1; s <= 1; s += 2) {
        const x = p.x + side.x * 0.3 * s, z = p.z + side.z * 0.3 * s;
        pos.push(x, terrainY(x, z) + 0.12, z); uv.push(t, s > 0 ? 1 : 0);
      }
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const ribbon = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xeaf4fa, roughness: 0.65, side: THREE.DoubleSide, emissive: 0x1c2c38, emissiveIntensity: 0.2 }));
    ribbon.receiveShadow = true; scene.add(ribbon);
    const flagCols = [0xc67c86, 0x3f7d77, 0xc67c86, 0x3f7d77, 0xc67c86];
    [0.12, 0.3, 0.48, 0.66, 0.84].forEach((t, i) => {
      const p = curve.getPoint(t);
      const g = new THREE.Group(); g.position.set(p.x - 0.34, terrainY(p.x - 0.34, p.z), p.z + 0.22); scene.add(g);
      addCyl(g, 0.018, 0.022, 0.75, 5, M(0x7b614b, 0.9), 0, 0.375, 0, false);
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.34, -0.09); shape.lineTo(0, -0.2); shape.closePath();
      const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: flagCols[i], roughness: 0.8, side: THREE.DoubleSide }));
      flag.position.set(0.02, 0.74, 0); g.add(flag);
    });
    // snowman
    const sx = -0.5, sz = 5.25, sy = terrainY(sx, sz);
    const sm = new THREE.Group(); sm.position.set(sx, sy, sz); scene.add(sm); snowmanGroup = sm;
    const ball = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), M(0xf4f8fb, 0.72)); m.position.y = y; m.castShadow = true; sm.add(m); };
    ball(0.28, 0.26); ball(0.2, 0.62); ball(0.14, 0.9);
    addCyl(sm, 0, 0.045, 0.16, 6, M(0xe08a56, 0.8), 0, 0.9, 0.2).rotation.x = Math.PI / 2;
    addCyl(sm, 0.17, 0.19, 0.06, 10, M(0x22333e, 0.8), 0, 1.02, 0);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17242c });
    [-0.05, 0.05].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat); e.position.set(ex, 0.94, 0.13); sm.add(e); });
    // Santa hat + red scarf
    const hatRed = M(0xb53031, 0.72), hatWhite = M(0xf3efe4, 0.6);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.28, 12), hatRed);
    hat.position.set(-0.02, 1.16, 0); hat.rotation.z = -0.18; hat.castShadow = true; sm.add(hat);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.032, 6, 16), hatWhite);
    brim.rotation.x = Math.PI / 2; brim.position.set(-0.01, 1.035, 0); sm.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), hatWhite);
    pom.position.set(-0.09, 1.30, 0); sm.add(pom);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 6, 16), M(0xb53031, 0.72));
    scarf.rotation.x = Math.PI / 2; scarf.position.set(0, 0.78, 0); sm.add(scarf);
    addBox(sm, 0.09, 0.28, 0.04, M(0xb53031, 0.72), 0.14, 0.64, 0.13, false).rotation.z = -0.2;
  })();

  /* 5 — winter cabin (A-frame chalet) */
  (() => {
    const g = makeHouse({ x: 7.3, z: 1.6, rot: -0.06, w: 1.95, h: 0.78, d: 1.55, body: 0xD6C4AC, roof: 0x2A4A5E, roofH: 1.72, glow: 2.2, windows: 1, wood: false, porch: true, chimney: false, shutters: false });
    const base = 0.32, h = 0.78, d = 1.55;
    const zf = d * 1.2 / 2 + 0.02;
    const ty = base + h + 0.12;
    const tri = new THREE.Shape(); tri.moveTo(-0.58, 0); tri.lineTo(0.58, 0); tri.lineTo(0, 1.0); tri.closePath();
    const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.02, 0.72), toneMapped: false }));
    triMesh.position.set(0, ty, zf); g.add(triMesh);
    const fm = M(0x3f2c20, 0.8);
    addBox(g, 1.22, 0.055, 0.05, fm, 0, ty - 0.025, zf + 0.03, false);
    addBox(g, 0.055, 1.08, 0.05, fm, 0, ty + 0.5, zf + 0.035, false);
    [0.2, 0.5, 0.78].forEach((hh) => {
      const wAt = 0.58 * (1 - hh / 1.0);
      addBox(g, wAt * 1.95, 0.035, 0.05, fm, 0, ty + hh, zf + 0.035, false);
    });
    const l1 = addBox(g, 1.32, 0.045, 0.05, fm, -0.32, ty + 0.5, zf + 0.035, false); l1.rotation.z = -1.05;
    const l2 = addBox(g, 1.32, 0.045, 0.05, fm, 0.32, ty + 0.5, zf + 0.035, false); l2.rotation.z = 1.05;
    addGlow(g, 0, ty + 0.5, zf + 0.35, 2.6, 0xffc27a, 0.5);
    addBox(g, 0.3, 0.82, 0.3, stoneMat, -0.62, ty + 0.58, -0.25);
    addBox(g, 0.38, 0.08, 0.38, M(0xeaf3f9, 0.7), -0.62, ty + 1.02, -0.25, false);
    // stacked firewood on the side
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4 - row; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.52, 7), woodMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(1.16 + col * 0.125 + row * 0.06, 0.09 + row * 0.115, 0.32);
        log.castShadow = true; g.add(log);
      }
    }
    // door wreath
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 16), M(0x2c5d4b, 0.85)); wreath.position.set(-0.44, 0.32 + 0.33, 0.815); g.add(wreath);
  })();

  let lighthouseBeam = null;
  let windmillBlades = null;
  /* 6 — observatory + lighthouse */
  (() => {
    const x = 11.1, z = -3.2, y = terrainY(x, z);
    const g = new THREE.Group(); g.position.set(x, y - 0.05, z); scene.add(g);
    addCyl(g, 0.96, 1.06, 1.06, 20, M(0xe6edf2, 0.82), 0, 0.53, 0);
    addCyl(g, 1.02, 1.02, 0.12, 20, M(0x4b6372, 0.8), 0, 1.1, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(0x9fc7da, 0.38, 0.22));
    dome.position.y = 1.14; dome.castShadow = true; g.add(dome);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.006, 0.018, 5, 30, Math.PI), M(0x6f99ae, 0.45, 0.3));
      rib.position.y = 1.14; rib.rotation.y = (i / 6) * Math.PI; g.add(rib);
    }
    addBox(g, 0.18, 0.62, 0.05, darkMat, 0, 1.55, 0.86, false);
    const scope = addCyl(g, 0.09, 0.11, 1.25, 10, M(0x3b4a55, 0.5, 0.35), 0.3, 2.0, 0.28);
    scope.rotation.z = -0.72; scope.rotation.x = 0.25;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), M(0xd8b67a, 0.4, 0.5)); lens.position.set(0.72, 2.31, 0.36); lens.rotation.z = -0.72; lens.rotation.x = 0.25; g.add(lens);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.42), windowMat); win.position.set(0, 0.6, 1.02); g.add(win);
    addGlow(g, 0, 0.62, 1.4, 2.0, 0xffc680, 0.55);
    // little stone terrace
    addCyl(g, 1.15, 1.2, 0.12, 20, stoneMat, 0, 0.0, 0, false);
    // lighthouse
    const lx = 12.9, lz = -0.4, ly = terrainY(lx, lz);
    const l = new THREE.Group(); l.position.set(lx, ly - 0.05, lz); scene.add(l); lighthouseGroup = l;
    addCyl(l, 0.52, 0.62, 0.35, 16, stoneMat, 0, 0.17, 0);
    addCyl(l, 0.38, 0.5, 2.25, 18, M(0xeef3f7, 0.7), 0, 1.47, 0);
    addCyl(l, 0.43, 0.47, 0.42, 18, M(0xc67c86, 0.8), 0, 1.24, 0);
    addCyl(l, 0.5, 0.5, 0.12, 16, M(0x394b57, 0.8), 0, 2.6, 0);
    // gallery rail
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      addCyl(l, 0.012, 0.014, 0.24, 4, M(0x394b57, 0.7), Math.cos(a) * 0.46, 2.74, Math.sin(a) * 0.46, false);
    }
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 5, 24), M(0x394b57, 0.7)); rail.rotation.x = Math.PI / 2; rail.position.y = 2.86; l.add(rail);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.38, 12), emitSoft); lamp.position.y = 2.82; l.add(lamp);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; addBox(l, 0.035, 0.42, 0.035, M(0x394b57, 0.75), Math.cos(a) * 0.27, 2.82, Math.sin(a) * 0.27, false); }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.5, 18), M(0xc67c86, 0.8)); roof.position.y = 3.27; roof.castShadow = true; l.add(roof);
    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 18), snowMat); roofSnow.position.y = 3.43; l.add(roofSnow);
    addGlow(l, 0, 2.82, 0, 2.6, 0xffdba2, 0.7);
    // rotating light beams
    lighthouseBeam = new THREE.Group(); lighthouseBeam.position.set(lx, ly - 0.05 + 2.82, lz); scene.add(lighthouseBeam);
    const beamGeo = new THREE.ConeGeometry(0.9, 7.5, 18, 1, true);
    beamGeo.translate(0, -3.75, 0); beamGeo.rotateZ(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe2ad, transparent: true, opacity: 0.085, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const beam1 = new THREE.Mesh(beamGeo, beamMat); lighthouseBeam.add(beam1);
    const beam2 = new THREE.Mesh(beamGeo, beamMat); beam2.rotation.y = Math.PI; lighthouseBeam.add(beam2);
  })();

  /* warm reflections on water */
  [[-17.7, 5.4, 3.2, 0.8, 0xffc27a, 0.3], [-19.1, 4.9, 2.0, 0.55, 0xffc27a, 0.25], [15.8, 2.0, 2.8, 0.7, 0xffd18f, 0.24], [-7.4, 8.7, 3.0, 0.7, 0xffbf7a, 0.2]].forEach(([x, z, w, h, c, o]) => {
    const sp = addGlow(scene, x, 0.05, z, 1, c, o); sp.scale.set(w, h, 1); sp.renderOrder = 1;
  });

  /* 7 — notebook shop (crooked storybook tower) */
  (() => {
    const x = -0.7, z = 2.1;
    const g = new THREE.Group(); g.position.set(x, terrainY(x, z) - 0.03, z); g.rotation.y = 0.06; scene.add(g);
    addCyl(g, 0.98, 1.08, 0.24, 26, stoneMat, 0, 0.02, 0);
    const base = 0.25;
    addCyl(g, 0.8, 0.9, 1.05, 24, woodWallMat, 0, base + 0.525, 0);
    addCyl(g, 0.93, 0.93, 0.06, 24, trimLightMat, 0, base + 0.98, 0, false);
    addCyl(g, 0.82, 0.82, 0.07, 24, trimLightMat, 0, base + 1.05, 0, false);
    addCyl(g, 0.64, 0.78, 1.25, 22, M(0x36566b, 0.86), 0, base + 1.05 + 0.62, 0);
    addCyl(g, 0.69, 0.69, 0.06, 22, trimLightMat, 0, base + 2.25, 0, false);
    const roofY = base + 2.3;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.95, 22), M(0x7d5a78, 0.8)); roof.position.y = roofY + 0.47; roof.castShadow = true; g.add(roof);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.8, 22), snowMat); snow.position.y = roofY + 0.53; g.add(snow);
    const chimney = addBox(g, 0.16, 0.6, 0.16, stoneMat, -0.3, roofY + 0.7, -0.15); chimney.rotation.z = 0.22;
    const chCap = addBox(g, 0.24, 0.06, 0.24, snowMat, -0.37, roofY + 1.0, -0.15, false); chCap.rotation.z = 0.22;
    addBox(g, 0.42, 0.68, 0.06, woodMat, 0, base + 0.34, 0.86, false);
    addBox(g, 0.5, 0.05, 0.065, trimLightMat, 0, base + 0.7, 0.87, false);
    addBox(g, 0.05, 0.68, 0.065, trimLightMat, -0.235, base + 0.34, 0.87, false);
    addBox(g, 0.05, 0.68, 0.065, trimLightMat, 0.235, base + 0.34, 0.87, false);
    const knob4 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), M(0xd8b67a, 0.3, 0.8)); knob4.position.set(0.13, base + 0.33, 0.9); g.add(knob4);
    const dglass = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), windowMat); dglass.position.set(0, base + 0.45, 0.895); g.add(dglass);
    [-0.95, -0.38, 0.38, 0.95].forEach((a) => addRadialWindow(g, 0.92, a, base + 0.55, 0.26, 0.4, false));
    [-0.8, 0, 0.8].forEach((a) => addRadialWindow(g, 0.75, a, base + 1.68, 0.22, 0.3, false));
    const signG = new THREE.Group(); signG.position.set(0.62, base + 1.0, 0.58); signG.rotation.y = 0.55; g.add(signG);
    addBox(signG, 0.05, 0.05, 0.45, woodTrimMat, 0, 0.18, -0.18, false);
    addBox(signG, 0.4, 0.3, 0.05, frameMat, 0, 0, 0.02, false);
    [-0.07, -0.005, 0.06].forEach((dy) => addBox(signG, 0.28, 0.022, 0.02, M(0x55626c, 0.8), 0, dy, 0.045, false));
    addGlow(signG, 0, 0, 0.2, 1.0, 0xffd9a0, 0.4);
    [[1.05, 0.11, 0.32, 0.42, 0.08, 0.5, 0xc67c86, 0], [1.04, 0.2, 0.3, 0.36, 0.075, 0.45, 0x3f7d77, 0.15], [1.07, 0.285, 0.28, 0.32, 0.07, 0.4, 0xd8b67a, -0.12]].forEach(([bx, by, bz, bw, bh, bd, col, rot]) => {
      const book = addBox(g, bw, bh, bd, M(col, 0.8), bx, by, bz, true); book.rotation.y = rot;
      const pages = addBox(g, bw * 0.86, bh * 0.55, bd * 0.9, M(0xf4efe4, 0.7), bx + 0.035, by, bz, false); pages.rotation.y = rot;
    });
    addBox(g, 0.06, 0.14, 0.06, emitSoft, 0.55, base + 0.72, 0.82, false); addGlow(g, 0.55, base + 0.72, 1.02, 1.0, 0xffc680, 0.55);
  })();

  /* ---------- village paths ---------- */
  (() => {
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xbcd4e3, roughness: 0.78, side: THREE.DoubleSide, emissive: 0x162a3a, emissiveIntensity: 0.15 });
    function ribbon(points2, width) {
      const pts = points2.map(([x, z]) => new THREE.Vector3(x, terrainY(x, z) + 0.12, z));
      const curve = new THREE.CatmullRomCurve3(pts);
      const N = 44, pos = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N; const p = curve.getPoint(t); const tan = curve.getTangent(t);
        const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
        for (let s = -1; s <= 1; s += 2) {
          const x = p.x + side.x * width * s, z = p.z + side.z * width * s;
          pos.push(x, terrainY(x, z) + 0.13, z);
        }
        if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, pathMat); m.receiveShadow = true; scene.add(m);
    }
    ribbon([[-9.6, 1.2], [-8.6, 3.4], [-7.4, 4.2]], 0.26);
    ribbon([[-7.4, 4.2], [-5.2, 2.4], [-3.6, 0.3]], 0.26);
    ribbon([[-3.6, 0.3], [-2.2, 1.1], [-0.7, 2.1]], 0.25);
    ribbon([[-0.7, 2.1], [0.2, 3.4], [1.2, 4.6]], 0.25);
    ribbon([[-3.6, 0.3], [0.4, -1.6], [4.2, -4.2]], 0.25);
    ribbon([[-0.7, 2.1], [3.0, 1.9], [7.3, 1.6]], 0.28);
    ribbon([[7.3, 1.6], [8.8, -0.6], [11.1, -3.2]], 0.25);
    ribbon([[4.2, -4.2], [7.8, -4.2], [11.1, -3.2]], 0.22);
  })();

  /* ---------- three different outbuildings: windmill, greenhouse, woodshed ---------- */
  (() => {
    // windmill
    const wx = 8.6, wz = -5.6;
    if (mainMask(wx, wz) > 0.15) {
      const g = new THREE.Group(); g.position.set(wx, terrainY(wx, wz) - 0.03, wz); g.rotation.y = 0.3; scene.add(g); windmillGroup = g;
      addCyl(g, 0.5, 0.68, 0.22, 16, stoneMat, 0, 0.02, 0);
      addCyl(g, 0.4, 0.55, 1.85, 16, stoneMat, 0, 0.22 + 0.925, 0);
      addCyl(g, 0.43, 0.43, 0.08, 16, woodTrimMat, 0, 1.25, 0, false);
      addBox(g, 0.3, 0.52, 0.05, woodMat, 0, 0.56, 0.55, false);
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.26), windowMat); wm.position.set(0, 1.0, 0.535); g.add(wm);
      addGlow(g, 0, 0.85, 0.8, 1.2, 0xffc27a, 0.5);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.62, 16), M(0x7d5a78, 0.8)); cap.position.y = 2.3; cap.castShadow = true; g.add(cap);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.45, 16), snowMat); snowCap.position.y = 2.42; g.add(snowCap);
      windmillBlades = new THREE.Group(); windmillBlades.position.set(0, 2.0, 0.58); g.add(windmillBlades);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), woodMat); hub.rotation.x = Math.PI / 2; hub.position.z = 0.08; windmillBlades.add(hub);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; windmillBlades.add(arm);
        addBox(arm, 0.05, 1.15, 0.04, woodMat, 0, 0.57, 0, false);
        addBox(arm, 0.24, 0.72, 0.025, M(0xe6edf2, 0.7), 0.12, 0.7, 0.01, false);
        for (let k = 0; k < 4; k++) addBox(arm, 0.26, 0.024, 0.03, woodMat, 0.12, 0.4 + k * 0.18, 0.025, false);
      }
    }
    // greenhouse
    const gx = -4.2, gz = -3.2;
    if (mainMask(gx, gz) > 0.15) {
      const g = new THREE.Group(); g.position.set(gx, terrainY(gx, gz) - 0.02, gz); g.rotation.y = 0.12; scene.add(g);
      addBox(g, 1.35, 0.16, 1.0, stoneMat, 0, 0.02, 0);
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ef, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
      const gFrame = M(0xf4efe4, 0.75);
      const w = 1.15, h = 0.78, d = 0.84;
      addBox(g, w * 0.96, h, 0.035, glassMat, 0, 0.16 + h / 2, d / 2, false);
      addBox(g, w * 0.96, h, 0.035, glassMat, 0, 0.16 + h / 2, -d / 2, false);
      addBox(g, 0.035, h, d * 0.96, glassMat, -w / 2, 0.16 + h / 2, 0, false);
      addBox(g, 0.035, h, d * 0.96, glassMat, w / 2, 0.16 + h / 2, 0, false);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => addBox(g, 0.045, h + 0.04, 0.045, gFrame, sx * w / 2, 0.16 + (h + 0.04) / 2, sz * d / 2, false));
      addBox(g, w + 0.06, 0.045, 0.05, gFrame, 0, 0.16 + h + 0.02, d / 2, false);
      addBox(g, w + 0.06, 0.045, 0.05, gFrame, 0, 0.16 + h + 0.02, -d / 2, false);
      [-w / 4, 0, w / 4].forEach((px) => { addBox(g, 0.03, h, 0.03, gFrame, px, 0.16 + h / 2, d / 2 + 0.02, false); addBox(g, 0.03, h, 0.03, gFrame, px, 0.16 + h / 2, -d / 2 - 0.02, false); });
      const gr = gableMesh(w * 0.98, d * 1.04, 0.5, glassMat); gr.position.y = 0.16 + h + 0.03; g.add(gr);
      const slopeAng = Math.atan2(0.5, w / 2);
      const sl = Math.hypot(w / 2, 0.5) + 0.05;
      const rb1 = addBox(g, sl, 0.04, 0.05, gFrame, -w / 4, 0.16 + h + 0.28, d / 2 + 0.02, false); rb1.rotation.z = slopeAng;
      const rb2 = addBox(g, sl, 0.04, 0.05, gFrame, w / 4, 0.16 + h + 0.28, d / 2 + 0.02, false); rb2.rotation.z = -slopeAng;
      addBox(g, 0.05, 0.05, d * 1.06, snowMat, 0, 0.16 + h + 0.535, 0, false);
      addBox(g, w * 0.5, 0.04, d * 0.5, M(0xd9b67a, 0.8), 0, 0.3, 0, false);
      addBox(g, w * 0.5, 0.06, 0.06, emitSoft, 0, 0.52, 0, false);
      for (let i = 0; i < 5; i++) {
        const px = -0.4 + i * 0.2, pz = i % 2 === 0 ? 0.12 : -0.14;
        addCyl(g, 0.07, 0.09, 0.16, 8, M(0xc67c86, 0.85), px, 0.44, pz, false);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), M(0x2f6a54, 0.9)); leaf.position.set(px, 0.62, pz); leaf.scale.y = 1.2; g.add(leaf);
      }
      addGlow(g, 0, 0.6, 0, 2.2, 0xffc27a, 0.4);
    }
    // woodshed
    const sx = 9.0, sz = 3.8;
    if (mainMask(sx, sz) > 0.15) {
      const g = new THREE.Group(); g.position.set(sx, terrainY(sx, sz) - 0.02, sz); g.rotation.y = -0.25; scene.add(g);
      addBox(g, 1.25, 0.12, 0.9, stoneMat, 0, 0.02, 0);
      [[-0.55, -0.36], [0.55, -0.36], [-0.55, 0.36], [0.55, 0.36]].forEach(([px, pz]) => addCyl(g, 0.035, 0.045, 0.95, 6, woodMat, px, 0.48, pz));
      addBox(g, 1.0, 0.16, 0.05, frameMat, 0, 0.82, 0.4, false);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 5 - row; col++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.8, 8), woodMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(-0.42 + col * 0.14 + row * 0.07, 0.18 + row * 0.135, 0.1);
          log.castShadow = true; g.add(log);
        }
      }
      const r1 = addBox(g, 1.42, 0.08, 1.08, woodMat, 0, 0.98, 0, true); r1.rotation.x = 0.12;
      const r2 = addBox(g, 1.42, 0.08, 1.06, snowMat, 0, 1.07, -0.04, false); r2.rotation.x = 0.12;
      addCyl(g, 0.18, 0.2, 0.26, 10, woodMat, 0.95, 0.13, 0.35, true);
      const axe = addBox(g, 0.05, 0.02, 0.45, woodTrimMat, 1.0, 0.42, 0.3, false); axe.rotation.x = 0.6; axe.rotation.z = 0.2;
      addBox(g, 0.05, 0.12, 0.05, emitSoft, 0.5, 0.6, 0.44, false); addGlow(g, 0.5, 0.6, 0.66, 1.0, 0xffc680, 0.5);
    }
  })();

  /* ---------- lampposts ---------- */
  const lampPts = [[-5.3, 2.6], [2.4, 1.5], [5.9, -1.5], [9.2, 0.9], [-1.7, -3.2], [0.4, 0.2], [-9.0, 2.7], [3.9, 2.9], [-12.6, 1.35]];
  lampPts.forEach(([x, z]) => {
    const y = terrainY(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    addCyl(g, 0.03, 0.045, 1.0, 6, M(0x394b57, 0.85), 0, 0.5, 0, false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), emitSoft); bulb.position.y = 1.02; g.add(bulb);
    addGlow(g, 0, 1.02, 0, 1.25, 0xffc680, 0.68);
  });

  /* ---------- entrance arch from the bridge ---------- */
  (() => {
    const ax = -9.15, az = 1.15, baseY = terrainY(ax, az);
    [-0.72, 0.72].forEach((dz) => {
      addCyl(scene, 0.06, 0.078, 1.5, 7, woodMat, ax, baseY + 0.75, az + dz);
      addCyl(scene, 0.12, 0.14, 0.14, 8, stoneMat, ax, terrainY(ax, az + dz) + 0.04, az + dz, false);
    });
    const arcWood = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 6, 26, Math.PI), woodMat);
    arcWood.rotation.y = Math.PI / 2; arcWood.position.set(ax, baseY + 1.5, az); arcWood.castShadow = true; scene.add(arcWood);
    const arcSnow = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.058, 6, 26, Math.PI), snowMat);
    arcSnow.rotation.y = Math.PI / 2; arcSnow.position.set(ax, baseY + 1.535, az); scene.add(arcSnow);
    for (let i = 0; i <= 16; i++) {
      const th = (i / 16) * Math.PI;
      const z = az - 0.72 * Math.cos(th), y = baseY + 1.45 + 0.72 * Math.sin(th);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), i % 3 === 0 ? emitWarm : emitSoft);
      b.position.set(ax - 0.07, y, z); scene.add(b);
      if (i % 4 === 0) addGlow(scene, ax - 0.07, y, z, 0.6, 0xffcb80, 0.5);
    }
    const sign = addBox(scene, 0.56, 0.2, 0.045, M(0x2f5166, 0.75), ax + 0.05, baseY + 1.4, az, false);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), emitWarm); star.position.set(ax + 0.08, baseY + 1.4, az); star.scale.set(0.55, 1, 1); scene.add(star);
  })();

  /* ---------- 广场：圣诞树、串灯、长椅、围栏、小物 ---------- */
  const PLAZA = { x: 3.3, z: -1.3 };
  (() => {
    const tx = PLAZA.x, tz = PLAZA.z, ty = terrainY(tx, tz);
    const g = new THREE.Group(); g.position.set(tx, ty, tz); scene.add(g); treeGroup = g;
    addCyl(g, 1.36, 1.46, 0.16, 32, stoneMat, 0, 0.0, 0, false);
    const snowRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.11, 8, 36), snowMat); snowRing.rotation.x = Math.PI / 2; snowRing.position.y = 0.1; g.add(snowRing);
    addCyl(g, 0.12, 0.17, 1.05, 8, woodMat, 0, 0.62, 0);
    const green = M(0x1c4b44, 0.9);
    [[0.98, 1.1, 1.02], [0.8, 0.95, 1.42], [0.62, 0.85, 1.82], [0.44, 0.75, 2.19], [0.27, 0.62, 2.5]].forEach(([r, hh, y]) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 11), green); c.position.y = y; c.castShadow = true; c.receiveShadow = true; g.add(c);
      const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, hh * 0.4, 11), snowMat); s.position.y = y + hh * 0.31; g.add(s);
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), emitWarm); star.position.y = 2.98; star.scale.set(1, 1.55, 0.5); star.rotation.y = 0.4; g.add(star);
    addGlow(g, 0, 2.98, 0, 1.8, 0xffd58a, 0.8);
    for (let i = 0; i < 74; i++) {
      const t = i / 73, y = 0.58 + t * 2.24, rad = 0.93 * (1 - t * 0.82), a = t * Math.PI * 2 * 4.4;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), i % 6 === 0 ? emitWarm : emitSoft);
      bulb.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(bulb);
      if (i % 8 === 0) addGlow(g, bulb.position.x, y, bulb.position.z, 0.62, 0xffca7a, 0.5);
    }
    const ornamentCols = [0xc67c86, 0xd8b67a, 0xf4efe4, 0x7da9b8, 0xa56b8a];
    for (let i = 0; i < 28; i++) {
      const t = (i + 0.5) / 28, y = 0.72 + t * 1.86, rad = 0.8 * (1 - t * 0.8), a = i * 2.37;
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M(ornamentCols[i % ornamentCols.length], 0.3, 0.4));
      o.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(o);
    }
    [[-0.55, 0, 0.3, 0.38, 0.28, 0.3, 0xc67c86], [0.42, 0, 0.42, 0.3, 0.24, 0.28, 0xd8b67a], [0.05, 0, 0.66, 0.26, 0.22, 0.26, 0x3f7d77]].forEach(([gx, gy, gz, gw, gh, gd, col]) => {
      addBox(g, gw, gh, gd, M(col, 0.8), gx, gy + gh / 2, gz, false);
      addBox(g, gw * 0.14, gh + 0.015, gd + 0.015, M(0xf1d9a8, 0.8), gx, gy + gh / 2, gz, false);
      addBox(g, gw * 0.5, 0.035, gd + 0.025, M(0xf1d9a8, 0.8), gx, gy + gh + 0.02, gz, false);
    });
    addGlow(g, 0, 1.6, 0, 5.9, 0xffc27a, 0.24);
    treeLight = new THREE.PointLight(0xffbf7a, 20, 6.5, 2); treeLight.position.set(tx, ty + 2.0, tz); scene.add(treeLight);
  })();
  // extra plaza lamps
  [[1.55, -2.45], [5.05, -2.65], [4.95, 0.35], [1.9, 0.45]].forEach(([x, z]) => {
    const y = terrainY(x, z); const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    addCyl(g, 0.03, 0.045, 1.08, 6, M(0x394b57, 0.85), 0, 0.54, 0, false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), emitSoft); bulb.position.y = 1.1; g.add(bulb);
    addGlow(g, 0, 1.1, 0, 1.4, 0xffc680, 0.68);
  });
  // string lights
  function addStringLights(a, b, count = 22, sag = 0.34) {
    const [x1, z1, h1] = a, [x2, z2, h2] = b;
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.055, 6, 5);
    const inst = new THREE.InstancedMesh(geo, emitSoft, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      const y = terrainY(x, z) + h1 + (h2 - h1) * t - Math.sin(t * Math.PI) * sag;
      dummy.position.set(x, y, z); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      if (i % 5 === 0) addGlow(g, x, y, z, 0.7, 0xffcd85, 0.45);
    }
    inst.castShadow = false; g.add(inst); scene.add(g);
    // thin wire
    const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => {
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      return new THREE.Vector3(x, terrainY(x, z) + h1 + (h2 - h1) * t - Math.sin(t * Math.PI) * sag, z);
    }));
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.012, 4, false), M(0x2d3d44, 0.8)); scene.add(wire);
  }
  addStringLights([-5.3, 2.6, 1.02], [-3.25, 0.9, 1.85], 20, 0.34);
  addStringLights([2.4, 1.5, 1.02], [6.4, 2.0, 1.82], 26, 0.44);
  addStringLights([5.9, -1.5, 1.02], [4.85, -3.4, 1.85], 18, 0.3);
  // fence
  function addFence(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(2, Math.round(len / 0.42)), ang = Math.atan2(z2 - z1, x2 - x1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, y = terrainY(x, z);
      addCyl(scene, 0.028, 0.038, 0.46, 5, woodTrimMat, x, y + 0.23, z, false);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), snowMat); cap.position.set(x, y + 0.48, z); cap.scale.y = 0.55; scene.add(cap);
    }
    [0.2, 0.36].forEach((h) => {
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      const rail = addBox(scene, len, 0.032, 0.038, woodTrimMat, mx, terrainY(mx, mz) + h, mz, false); rail.rotation.y = -ang;
    });
  }
  addFence(8.55, 0.7, 8.92, 2.6); addFence(8.92, 2.6, 7.95, 3.1);
  addFence(2.85, -5.02, 5.35, -5.02);
  // bench
  function addBench(x, z, rot) {
    const g = new THREE.Group(); g.position.set(x, terrainY(x, z), z); g.rotation.y = rot; scene.add(g);
    addBox(g, 0.74, 0.06, 0.28, woodMat, 0, 0.32, 0, true);
    addBox(g, 0.74, 0.28, 0.055, woodMat, 0, 0.55, -0.15, true);
    [-0.28, 0.28].forEach((lx) => { addBox(g, 0.055, 0.32, 0.26, woodTrimMat, lx, 0.16, 0, false); });
    addBox(g, 0.74, 0.035, 0.28, snowMat, 0, 0.36, 0.02, false);
    addBox(g, 0.74, 0.035, 0.06, snowMat, 0, 0.7, -0.16, false);
  }
  addBench(1.75, -1.35, Math.PI / 2);
  addBench(3.35, 0.25, Math.PI);
  // crates & barrels near harbor
  [[-17.3, 1.65, 0.36, 0xc67c86], [-17.05, 1.95, 0.28, 0x3f7d77]].forEach(([x, z, s, c]) => {
    const y = terrainY(x, z); addBox(scene, s, s * 0.9, s, woodMat, x, y + s * 0.45, z, true);
    addBox(scene, s * 1.05, 0.035, s * 1.05, M(c, 0.8), x, y + s * 0.9, z, false);
  });
  [[-17.75, 1.35], [-16.55, 1.95]].forEach(([x, z]) => {
    const y = terrainY(x, z); addCyl(scene, 0.16, 0.19, 0.4, 12, woodMat, x, y + 0.2, z, true);
    addCyl(scene, 0.175, 0.185, 0.04, 12, M(0x2f3a40, 0.6, 0.3), x, y + 0.12, z, false);
    addCyl(scene, 0.175, 0.185, 0.04, 12, M(0x2f3a40, 0.6, 0.3), x, y + 0.3, z, false);
  });
  // mailbox & signpost
  (() => {
    const x = -16.15, z = 1.95, y = terrainY(x, z);
    addCyl(scene, 0.035, 0.045, 0.72, 6, woodMat, x, y + 0.36, z, false);
    addBox(scene, 0.26, 0.2, 0.4, M(0xc67c86, 0.7), x, y + 0.78, z, false);
    addBox(scene, 0.3, 0.045, 0.44, snowMat, x, y + 0.9, z, false);
    const sx = -8.35, sz = 2.75, sy = terrainY(sx, sz);
    addCyl(scene, 0.045, 0.06, 1.1, 6, woodMat, sx, sy + 0.55, sz, false);
    const a1 = addBox(scene, 0.62, 0.15, 0.045, woodTrimMat, sx + 0.18, sy + 0.85, sz, false); a1.rotation.y = 0.25; a1.rotation.z = -0.08;
    const a2 = addBox(scene, 0.52, 0.14, 0.045, woodTrimMat, sx - 0.12, sy + 0.62, sz + 0.05, false); a2.rotation.y = -0.3; a2.rotation.z = 0.08;
    addBox(scene, 0.2, 0.05, 0.2, snowMat, sx, sy + 1.12, sz, false);
  })();

  /* ---------- trees (instanced) ---------- */
  {
    const rng = (() => { let s = 20270101; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const trees = [];
    let guard = 0;
    while (trees.length < 88 && guard++ < 6000) {
      const x = -10.5 + rng() * 26, z = -9.2 + rng() * 18;
      const m = mainMask(x, z);
      if (m < 0.2) continue;
      if (nearSite(x, z, 2.62)) continue;
      if ((x - PLAZA.x) ** 2 + (z - PLAZA.z) ** 2 < 2.85 * 2.85) continue;
      if ((x - 8.6) ** 2 + (z + 5.6) ** 2 < 1.8 * 1.8) continue;
      if ((x + 4.2) ** 2 + (z + 3.2) ** 2 < 1.6 * 1.6) continue;
      if ((x - 9.0) ** 2 + (z - 3.8) ** 2 < 1.5 * 1.5) continue;
      if (x > 9.8 && z < -1.5) continue;
      trees.push({ x, z, s: 0.64 + rng() * 0.62, w: 0.92 + rng() * 0.16, r: rng() * Math.PI * 2 });
    }
    guard = 0; let isletTrees = 0;
    while (isletTrees < 7 && guard++ < 600) {
      const x = -19.2 + rng() * 6.0, z = -1.6 + rng() * 5.2;
      if (isletMask(x, z) < 0.22) continue;
      if ((x + 16.95) ** 2 + (z - 0.55) ** 2 < 2.2 * 2.2) continue;
      trees.push({ x, z, s: 0.55 + rng() * 0.45, w: 0.92 + rng() * 0.16, r: rng() * Math.PI * 2 }); isletTrees++;
    }
    // young saplings tucked around the mature trees
    for (let i = 0; i < 18; i++) {
      const b = trees[Math.floor(rng() * trees.length)];
      const ang = rng() * Math.PI * 2, dd = 0.8 + rng() * 1.9;
      const x = b.x + Math.cos(ang) * dd, z = b.z + Math.sin(ang) * dd;
      if (mainMask(x, z) < 0.22 || nearSite(x, z, 1.8)) continue;
      if ((x - PLAZA.x) ** 2 + (z - PLAZA.z) ** 2 < 2.0 * 2.0) continue;
      trees.push({ x, z, s: 0.34 + rng() * 0.22, w: 0.9 + rng() * 0.2, r: rng() * Math.PI * 2 });
    }
    const count = trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.052, 0.10, 0.62, 7).translate(0, 0.31, 0);
    // five layered boughs per fir — taller, more readable silhouette than the old 3 cones
    const tiers = [
      { r: 0.52, h: 0.72, y: 0.78, col: 0x163d36 },
      { r: 0.42, h: 0.68, y: 1.10, col: 0x1b4a40 },
      { r: 0.32, h: 0.62, y: 1.40, col: 0x22564a },
      { r: 0.22, h: 0.56, y: 1.68, col: 0x296255 },
      { r: 0.12, h: 0.48, y: 1.92, col: 0x2e6a5b }
    ];
    const greenIMs = tiers.map((t) => new THREE.InstancedMesh(
      new THREE.ConeGeometry(t.r, t.h, 13).translate(0, t.y, 0), M(t.col, 0.9), count
    ));
    const snowIMs = tiers.slice(1).map((t) => new THREE.InstancedMesh(
      new THREE.ConeGeometry(t.r * 0.60, t.h * 0.24, 13).translate(0, t.y + t.h * 0.12, 0), snowMat, count
    ));
    const trunkIM = new THREE.InstancedMesh(trunkGeo, M(0x493529, 0.94), count);
    const dummy = new THREE.Object3D();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, terrainY(t.x, t.z) - 0.05, t.z);
      dummy.rotation.set(0, t.r, 0);
      dummy.scale.set(t.s * (t.w || 1), t.s, t.s * (t.w || 1));
      dummy.updateMatrix();
      trunkIM.setMatrixAt(i, dummy.matrix);
      greenIMs.forEach((im) => im.setMatrixAt(i, dummy.matrix));
      snowIMs.forEach((im) => im.setMatrixAt(i, dummy.matrix));
    });
    [trunkIM, ...greenIMs, ...snowIMs].forEach((im) => { im.castShadow = true; im.receiveShadow = true; scene.add(im); });

    // low snow drifts hugging tree bases & open snowfields
    const drifts = [];
    trees.forEach((t) => {
      if (rng() > 0.62) return;
      const ang = rng() * Math.PI * 2, dd = 0.35 + rng() * 0.75;
      const x = t.x + Math.cos(ang) * dd, z = t.z + Math.sin(ang) * dd;
      if (mainMask(x, z) > 0.12) drifts.push({ x, z, sx: 0.55 + rng() * 0.8, sy: 0.16 + rng() * 0.12, sz: 0.42 + rng() * 0.65, r: rng() * 6.28 });
    });
    let dguard = 0;
    while (drifts.length < 125 && dguard++ < 2500) {
      const x = -10.2 + rng() * 25.5, z = -8.8 + rng() * 17.2;
      if (mainMask(x, z) < 0.18 || nearSite(x, z, 1.45)) continue;
      if ((x - PLAZA.x) ** 2 + (z - PLAZA.z) ** 2 < 1.9 * 1.9) continue;
      drifts.push({ x, z, sx: 0.45 + rng() * 0.8, sy: 0.13 + rng() * 0.11, sz: 0.4 + rng() * 0.55, r: rng() * 6.28 });
    }
    const driftIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 9, 5), snowMat, drifts.length);
    drifts.forEach((d, i) => {
      dummy.position.set(d.x, terrainY(d.x, d.z) + d.sy * 0.48, d.z);
      dummy.rotation.set(0, d.r, 0); dummy.scale.set(d.sx, d.sy, d.sz); dummy.updateMatrix();
      driftIM.setMatrixAt(i, dummy.matrix);
    });
    driftIM.castShadow = false; driftIM.receiveShadow = true; scene.add(driftIM);

    // sculpted snow banks hugging the shoreline
    const bankPts = [];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2 + 0.11;
      const ca = Math.cos(a), sa = Math.sin(a);
      let lo = 0.2, hi = 1.45;
      for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (mainMask(2.5 + ca * 12.9 * mid, -0.3 + sa * 8.8 * mid) > 0) lo = mid; else hi = mid; }
      const k = (lo + hi) / 2;
      const x = 2.5 + ca * 12.9 * k * 0.985, z = -0.3 + sa * 8.8 * k * 0.985;
      if (x < -9.0 && z > -0.1 && z < 3.4) continue;
      bankPts.push({ x, z, r: -a + Math.PI / 2, sx: 0.7 + rng() * 0.75, sy: 0.16 + rng() * 0.12, sz: 0.45 + rng() * 0.35 });
    }
    const bankIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 9, 5), snowMat, bankPts.length);
    bankPts.forEach((b, i) => { dummy.position.set(b.x, terrainY(b.x, b.z) + b.sy * 0.42, b.z); dummy.rotation.set(0, b.r, 0); dummy.scale.set(b.sx, b.sy, b.sz); dummy.updateMatrix(); bankIM.setMatrixAt(i, dummy.matrix); });
    bankIM.castShadow = false; bankIM.receiveShadow = true; scene.add(bankIM);

    // a handful of little path lanterns with warm pools of light
    const lampSpots = [[-6.1, 3.35], [-2.3, 4.05], [0.15, -2.85], [2.2, 1.35], [5.6, 0.4], [6.9, -2.2], [8.6, 2.5], [-6.8, -2.3]];
    lampSpots.forEach(([lx, lz]) => {
      if (mainMask(lx, lz) < 0.18 || nearSite(lx, lz, 1.12)) return;
      if ((lx - PLAZA.x) ** 2 + (lz - PLAZA.z) ** 2 < 1.5 * 1.5) return;
      const ly = terrainY(lx, lz);
      const lg = new THREE.Group(); lg.position.set(lx, ly, lz); scene.add(lg);
      const dark = M(0x292f35, 0.85);
      addCyl(lg, 0.032, 0.05, 1.12, 6, dark, 0, 0.56, 0);
      addBox(lg, 0.17, 0.035, 0.17, dark, 0, 1.32, 0, false);
      addBox(lg, 0.15, 0.035, 0.15, dark, 0, 1.11, 0, false);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.18, 8), emitWarm);
      glass.position.y = 1.215; lg.add(glass);
      addBox(lg, 0.19, 0.05, 0.19, snowMat, 0, 1.36, 0, false);
      addGlow(lg, 0, 1.22, 0, 1.25, 0xffc680, 0.52);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffc680, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.035; lg.add(pool);
    });

    // sparse glints on the snow surface
    const glintPos = [];
    let gg = 0;
    while (glintPos.length < 360 && gg++ < 3000) {
      const x = -10 + rng() * 25, z = -8.8 + rng() * 17;
      if (mainMask(x, z) < 0.2 || nearSite(x, z, 0.8)) continue;
      glintPos.push(x, terrainY(x, z) + 0.06 + rng() * 0.05, z);
    }
    const glintGeo = new THREE.BufferGeometry();
    glintGeo.setAttribute('position', new THREE.Float32BufferAttribute(glintPos, 3));
    const glintMat = new THREE.PointsMaterial({ map: glowTex, color: 0xd9efff, size: 0.085, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const glints = new THREE.Points(glintGeo, glintMat); glints.renderOrder = 4; scene.add(glints);

    // snow-covered bushes
    const bushPos = []; let bg = 0;
    while (bushPos.length < 44 && bg++ < 3000) {
      const x = -10 + rng() * 25, z = -8.8 + rng() * 17;
      if (mainMask(x, z) < 0.26) continue;
      if (nearSite(x, z, 1.8)) continue;
      if ((x - PLAZA.x) ** 2 + (z - PLAZA.z) ** 2 < 2.0 * 2.0) continue;
      if ((x - 8.6) ** 2 + (z + 5.6) ** 2 < 1.7 * 1.7) continue;
      if ((x + 4.2) ** 2 + (z + 3.2) ** 2 < 1.5 * 1.5) continue;
      if ((x - 9.0) ** 2 + (z - 3.8) ** 2 < 1.4 * 1.4) continue;
      bushPos.push({ x, z, s: 0.55 + rng() * 0.65, r: rng() * 6.28 });
    }
    const bushIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 7, 5), M(0x1c463f, 0.92), bushPos.length);
    const bushCapIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.37, 7, 5), snowMat, bushPos.length);
    const bd = new THREE.Object3D();
    bushPos.forEach((b, i) => {
      bd.position.set(b.x, terrainY(b.x, b.z) + 0.08 * b.s, b.z); bd.rotation.set(0, b.r, 0); bd.scale.set(b.s, b.s * 0.62, b.s); bd.updateMatrix(); bushIM.setMatrixAt(i, bd.matrix);
      bd.position.y += 0.2 * b.s; bd.scale.set(b.s * 0.94, b.s * 0.35, b.s * 0.94); bd.updateMatrix(); bushCapIM.setMatrixAt(i, bd.matrix);
    });
    [bushIM, bushCapIM].forEach((im) => { im.castShadow = true; im.receiveShadow = true; scene.add(im); });
  }
  // a few frosted bare trees
  (() => {
    function addBareTree(x, z, s = 1) {
      if (mainMask(x, z) < 0.15) return;
      const g = new THREE.Group(); g.position.set(x, terrainY(x, z), z); g.scale.setScalar(s); scene.add(g);
      addCyl(g, 0.055, 0.095, 1.15, 6, M(0x4a3a2e, 0.9), 0, 0.58, 0);
      const branchDefs = [[-0.38, 0.92, 0.5, -0.6, 0.1], [0.42, 1.02, 0.55, 0.55, -0.2], [-0.2, 1.18, 0.42, -0.35, 0.5], [0.25, 1.3, 0.45, 0.45, 0.3], [0.02, 1.22, 0.4, -0.05, -0.55]];
      branchDefs.forEach(([bx, by, len, rz, rx]) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, len, 5), M(0x4a3a2e, 0.9));
        b.position.set(bx * 0.5, by, 0.05); b.rotation.set(rx, 0, rz); b.castShadow = true; g.add(b);
        const tip = new THREE.Vector3(0, len / 2, 0).applyEuler(b.rotation).add(b.position);
        const snow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), snowMat); snow.position.copy(tip); snow.scale.y = 0.55; g.add(snow);
      });
      [[-0.48, 1.35, 0.1], [0.52, 1.5, -0.1], [0.0, 1.62, 0.15]].forEach(([bx, by, bz], i) => {
        if (i % 2 === 0) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), emitSoft); bulb.position.set(bx * 0.62, by, bz); g.add(bulb); addGlow(g, bx * 0.62, by, bz, 0.55, 0xffca7c, 0.45); }
      });
    }
    [[-9.7, -1.4, 0.95], [-2.7, -4.2, 1.0], [0.7, -4.35, 0.9], [6.0, 4.0, 0.9], [11.7, 1.8, 0.85], [-5.1, 3.15, 0.9], [-1.5, -1.0, 0.85], [7.6, -2.0, 0.8]].forEach(([x, z, s]) => addBareTree(x, z, s));
  })();

  /* ---------- rocks & ice floes ---------- */
  {
    const rng = (() => { let s = 42; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
    const rockMat = M(0x3a4d59, 0.95);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const rr = 1.01 + rng() * 0.035;
      const x = 2.5 + Math.cos(a) * 12.9 * rr, z = -0.3 + Math.sin(a) * 8.8 * rr;
      if (x < -9.5 && z > 0 && z < 3) continue;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + rng() * 0.34, 0), rockMat);
      const rad = 0.28 + rng() * 0.34;
      rock.position.set(x, 0.02 + rng() * 0.1, z); rock.scale.y = 0.7 + rng() * 0.3; rock.rotation.set(rng(), rng() * 6, rng());
      rock.castShadow = true; rock.receiveShadow = true; scene.add(rock);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.82, 8, 4), snowMat);
      cap.scale.set(1, 0.3, 1); cap.position.set(x, rock.position.y + rad * rock.scale.y * 0.72, z); cap.rotation.y = rng() * 6; scene.add(cap);
    }
    const floeMat = new THREE.MeshStandardMaterial({ color: 0xd8ecf6, roughness: 0.55, transparent: true, opacity: 0.82 });
    [[-20.8, -1.4, 0.7], [-21.4, 4.6, 0.5], [14.8, 5.6, 0.6], [-6.4, 8.6, 0.55], [4.6, 9.6, 0.45], [17.2, 2.4, 0.5]].forEach(([x, z, r], i) => {
      const floe = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.09, 7), floeMat);
      floe.position.set(x, 0.05, z); floe.rotation.y = i * 0.9; scene.add(floe);
    });
  }

  /* ---------- Christmas decorations: gifts, candy canes, festoon lights ---------- */
  (() => {
    const red = M(0xb83236, 0.72), green = M(0x275c49, 0.82), gold = M(0xd8b36a, 0.35, 0.45);
    const ribbon = M(0xf2ddb0, 0.75), white = M(0xf4f0e6, 0.6);
    const redEm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 0.32, 0.24), toneMapped: false });
    const greenEm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.25, 0.62), toneMapped: false });
    const giftCols = [0xb83236, 0x2c6d53, 0xd2a75c, 0x8f3e50];
    const addGift = (x, z, size, col) => {
      const g = new THREE.Group(); g.position.set(x, terrainY(x, z), z); g.rotation.y = rnd() * 0.9 - 0.45; scene.add(g);
      addBox(g, size, size * 0.78, size, M(col, 0.78), 0, size * 0.39, 0, true);
      addBox(g, size * 0.16, size * 0.8, size * 1.04, ribbon, 0, size * 0.39, 0, false);
      addBox(g, size * 1.04, size * 0.8, size * 0.16, ribbon, 0, size * 0.39, 0, false);
      [-1, 1].forEach((d) => {
        const bow = new THREE.Mesh(new THREE.SphereGeometry(size * 0.13, 7, 5), ribbon);
        bow.scale.set(1.15, 0.7, 0.8); bow.position.set(d * size * 0.12, size * 0.84, 0); g.add(bow);
      });
      const knot = new THREE.Mesh(new THREE.SphereGeometry(size * 0.075, 7, 5), ribbon);
      knot.position.set(0, size * 0.85, 0); g.add(knot);
    };
    [[1.6, -2.8, 0.28, 0], [5.1, -0.1, 0.22, 1], [8.3, 3.3, 0.30, 2], [-4.6, 6.1, 0.24, 0], [-3.1, -0.9, 0.20, 2], [6.0, 5.7, 0.22, 3], [-8.4, -2.4, 0.22, 1], [0.6, 7.1, 0.24, 2]]
      .forEach(([x, z, sz, ci]) => addGift(x, z, sz, giftCols[ci]));

    const candyCane = (x, z, rot = 0) => {
      const g = new THREE.Group(); g.position.set(x, terrainY(x, z), z); g.rotation.y = rot; scene.add(g);
      addCyl(g, 0.035, 0.045, 0.62, 6, white, 0, 0.31, 0, true);
      for (let i = 0; i < 4; i++) addCyl(g, 0.043, 0.043, 0.062, 6, red, 0, 0.08 + i * 0.14, 0, false);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 6, 14, Math.PI), white);
      hook.position.set(0.13, 0.62, 0); g.add(hook);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.039, 6, 14, Math.PI), red);
      band.position.set(0.13, 0.62, 0.005); band.scale.set(1.01, 1.01, 1.01); g.add(band);
    };
    [[-8.2, 0.4, 0.2], [-6.6, 3.9, 0.8], [-0.6, 6.6, 0.4], [3.0, 3.7, 0.7], [6.2, -2.6, 0.3], [-9.6, 2.9, 0.6]]
      .forEach(([x, z, rot]) => candyCane(x, z, rot));

    const bulbMats = [emitWarm, emitSoft, redEm, greenEm];
    const glowCols = [0xffc57a, 0xffe0b0, 0xff6658, 0x66e0a0];
    const lightString = (ax, az, bx, bz, sag = 0.35) => {
      const ay = terrainY(ax, az) + 1.04, by = terrainY(bx, bz) + 1.04;
      const n = Math.max(8, Math.round(Math.hypot(bx - ax, bz - az) / 0.42));
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n; const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const y = ay + (by - ay) * t - Math.sin(t * Math.PI) * sag;
        pts.push(new THREE.Vector3(x, y, z));
        if (i > 0 && i < n) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), bulbMats[i % 4]);
          b.position.set(x, y - 0.045, z); scene.add(b);
          if (i % 4 === 0) addGlow(scene, x, y - 0.045, z, 0.72, glowCols[i % 4], 0.58);
        }
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2c2320, transparent: true, opacity: 0.72 }));
      scene.add(line);
    };
    [[-5.3, 2.6, -9.0, 2.7], [2.4, 1.5, 5.9, -1.5], [5.9, -1.5, 9.2, 0.9], [-1.7, -3.2, 0.4, 0.2]]
      .forEach(([ax, az, bx, bz]) => lightString(ax, az, bx, bz));

    // red bows on the entrance arch posts
    const ax = -9.15, az = 1.15;
    [-0.72, 0.72].forEach((dz) => {
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), red);
      bow.position.set(ax - 0.08, terrainY(ax, az + dz) + 1.48, az + dz); bow.scale.set(0.8, 0.65, 1.25); scene.add(bow);
    });
  })();

  /* ---------- Christmas village: banner, hand-built Santa, plush teddy, mini trees, ribbon bows ---------- */
  (() => {
    const cRed = M(0xc43138, 0.72);
    const cDeepRed = M(0x8c2029, 0.78);
    const cGreen = M(0x1e5a42, 0.88);
    const cWhite = M(0xf5f1e8, 0.72);
    const cGold = M(0xd9b36a, 0.36, 0.5);
    const cDark = M(0x241a17, 0.7);
    const cWood = M(0x4c3025, 0.9);
    const cSkin = M(0xe9b997, 0.75);
    const cCheek = M(0xdb8a80, 0.8);
    const cFur = M(0x764b2c, 0.96);
    const cCream = M(0xcdb286, 0.96);
    const cFurDark = M(0x0f0a07, 0.45);
    const cThread = M(0x3b2414, 0.9);
    const bowRed = M(0x8c1c26, 0.55);
    const emRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.28, 0.23), toneMapped: false });
    const emGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.25, 0.6), toneMapped: false });
    const emGold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.08, 0.48), toneMapped: false });

    const ball = (parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 18) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.75))), mat);
      m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const cap = (parent, r, len, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const ribbonBow = (parent, x, y, z, sc) => {
      [-1, 1].forEach((d) => {
        const lobe = ball(parent, 0.10 * sc, cRed, x + d * 0.11 * sc, y, z + 0.02 * sc, 1.55, 0.82, 0.45, 12);
        lobe.rotation.z = d * 0.35;
        const tail = ball(parent, 0.085 * sc, cRed, x + d * 0.07 * sc, y - 0.17 * sc, z, 0.55, 1.5, 0.32, 10);
        tail.rotation.z = d * 0.30;
      });
      ball(parent, 0.055 * sc, cRed, x, y, z + 0.045 * sc, 1, 1, 1, 12);
    };

    // red ribbon bows on the lampposts
    lampPts.forEach(([x, z]) => ribbonBow(scene, x, terrainY(x, z) + 0.72, z, 0.95));

    // little decorated Christmas trees, clearly readable from the default view
    const miniTree = (x, z, h) => {
      const gy = terrainY(x, z); const g = new THREE.Group(); g.position.set(x, gy, z); g.rotation.y = 0.35; scene.add(g);
      addCyl(g, h * 0.045, h * 0.06, h * 0.34, 8, cWood, 0, h * 0.17, 0, false);
      [[h * 0.36, h * 0.43, h * 0.36], [h * 0.29, h * 0.38, h * 0.61], [h * 0.21, h * 0.33, h * 0.86]].forEach(([r, hh, y]) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 14), cGreen); c.position.y = y; c.castShadow = true; c.receiveShadow = true; g.add(c);
      });
      const om = [cRed, cGold, M(0x5d8fb2, 0.25, 0.35, 0x173044, 0.2), cWhite];
      for (let i = 0; i < 16; i++) {
        const t = (i + 0.4) / 16; const y = h * (0.24 + t * 0.68); const rad = h * 0.31 * (1 - t * 0.88); const a = i * 2.37;
        ball(g, Math.max(0.045, h * 0.030), om[i % om.length], Math.cos(a) * rad, y, Math.sin(a) * rad, 1, 1, 1, 10);
      }
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(h * 0.055, 0), emGold);
      st.position.y = h * 1.04; st.scale.set(1, 1.6, 0.55); g.add(st);
      addGlow(g, 0, h * 1.04, 0, h * 0.5, 0xffd58a, 0.62);
    };
    miniTree(5.9, 2.5, 1.85); miniTree(-4.9, 5.35, 2.0); miniTree(9.0, -2.35, 1.9); miniTree(8.3, 4.3, 1.75);

    // lit MERRY CHRISTMAS sign with wooden posts, firmly planted in the snow
    const sgx = -2.05, sgz = 4.15, sgy = terrainY(sgx, sgz);
    const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 288; const sg = sc.getContext('2d');
    const rr = (x, y, w, h, r) => { sg.beginPath(); sg.moveTo(x + r, y); sg.arcTo(x + w, y, x + w, y + h, r); sg.arcTo(x + w, y + h, x, y + h, r); sg.arcTo(x, y + h, x, y, r); sg.arcTo(x, y, x + w, y, r); sg.closePath(); };
    sg.fillStyle = '#5e1a22'; rr(8, 8, 1008, 272, 28); sg.fill();
    sg.lineWidth = 10; sg.strokeStyle = '#d9b36a'; rr(14, 14, 996, 260, 24); sg.stroke();
    sg.lineWidth = 2; sg.strokeStyle = 'rgba(255,230,170,.55)'; rr(30, 30, 964, 228, 16); sg.stroke();
    sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillStyle = '#f9edda'; sg.font = 'bold 86px Georgia, "Times New Roman", serif';
    sg.fillText('MERRY CHRISTMAS', 512, 122);
    sg.fillStyle = '#e6bf78'; sg.font = '600 27px Georgia, "Times New Roman", serif';
    sg.fillText('W I N T E R L A N D   ·   0 1 0 1', 512, 214);
    const signTex = new THREE.CanvasTexture(sc); signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 0.83), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
    sign.position.set(sgx, sgy + 1.62, sgz); sign.rotation.y = 0.08; scene.add(sign);
    [-1.36, 1.36].forEach((dx) => {
      addCyl(scene, 0.07, 0.09, 2.08, 7, cWood, sgx + dx, sgy + 1.04, sgz - 0.04, true);
      const snowcap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 8), snowMat); snowcap.position.set(sgx + dx, sgy + 2.16, sgz - 0.04); scene.add(snowcap);
    });
    for (let i = 0; i < 17; i++) {
      const t = i / 16, x = sgx - 1.36 + t * 2.72, y = sgy + 2.05 - Math.sin(t * Math.PI) * 0.10;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), i % 3 === 0 ? emRed : (i % 3 === 1 ? emGold : emGreen));
      b.position.set(x, y, sgz + 0.03); scene.add(b);
      if (i % 4 === 0) addGlow(scene, x, y, sgz + 0.1, 0.62, i % 3 === 0 ? 0xff6658 : 0xffd58a, 0.5);
    }
    addGlow(scene, sgx, sgy + 1.4, sgz + 0.2, 3.2, 0xffc178, 0.22);

  })();

  /* ---------- snow particles ---------- */
  const snowCount = smallScreen ? 360 : 520;
  let snowBoost = 0;
  const snowPos = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = -24 + Math.random() * 48;
    snowPos[i * 3 + 1] = Math.random() * 16;
    snowPos[i * 3 + 2] = -14 + Math.random() * 28;
    snowVel[i] = 0.35 + Math.random() * 0.65;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  scene.add(snowPoints);

  /* ---------- island easter eggs (own gameplay) ---------- */
  const eggHits = [];
  const eggPositions = {
    tree: [PLAZA.x, terrainY(PLAZA.x, PLAZA.z) + 1.75, PLAZA.z, 1.75],
    snowman: [-0.5, terrainY(-0.5, 5.25) + 0.75, 5.25, 0.8],
    stage: [-7.4, terrainY(-7.4, 4.2) + 1.35, 4.2, 2.0],
    lighthouse: [12.9, terrainY(12.9, -0.4) + 2.8, -0.4, 1.0],
    windmill: [8.6, terrainY(8.6, -5.6) + 2.1, -5.6, 1.25],
    moon: [-8.5, 8.4, -7, 0.4]
  };
  Object.entries(eggPositions).forEach(([id, [x, y, z, r]]) => {
    if (id === 'moon') return;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    mesh.position.set(x, y, z); mesh.userData.egg = id; scene.add(mesh); eggHits.push(mesh);
  });
  const EGG_COLORS = { tree: 0xffcf85, snowman: 0xe9f6ff, stage: 0xffc27a, lighthouse: 0xffe7b0, windmill: 0xd7e8ff, moon: 0xffefc4 };
  function spawnBurst(id, count = 40) {
    const p = eggPositions[id]; if (!p) return;
    const [x, y, z] = p; const color = EGG_COLORS[id] || 0xffe0a0;
    const positions = new Float32Array(count * 3); const vel = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2, s = 1.2 + Math.random() * 2.4;
      positions[i * 3] = (Math.random() - 0.5) * 0.4; positions[i * 3 + 1] = (Math.random() - 0.5) * 0.3; positions[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      vel.push(new THREE.Vector3(Math.cos(a) * Math.cos(e) * s, Math.abs(Math.sin(e)) * s + 0.8, Math.sin(a) * Math.cos(e) * s));
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const pts = new THREE.Points(geo, mat); pts.position.set(x, y + 0.2, z); pts.renderOrder = 4; scene.add(pts);
    bursts.push({ pts, vel, life: 1, max: 1 });
  }
  function triggerEgg(id) {
    if (id === 'tree') { treeBoost = 1; spawnBurst('tree', 46); }
    else if (id === 'snowman') { snowmanBoost = 1; spawnBurst('snowman', 30); }
    else if (id === 'stage') { stageBoost = 1; spawnBurst('stage', 44); }
    else if (id === 'lighthouse') { lighthouseBoost = 1; spawnBurst('lighthouse', 42); }
    else if (id === 'windmill') { windmillBoost = 1; spawnBurst('windmill', 32); }
    else if (id === 'moon') { snowBoost = Math.max(snowBoost, 0.55); spawnBurst('moon', 36); }
  }
  const raycaster = new THREE.Raycaster();
  const tapVec = new THREE.Vector2();
  function pickEgg(e) {
    if (tryLanternTap(e)) return;
    if (tryRadioTap(e)) return;
    const rect = canvas.getBoundingClientRect();
    tapVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    tapVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(tapVec, camera);
    const hits = raycaster.intersectObjects(eggHits, false);
    if (!hits.length) return;
    const id = hits[0].object.userData.egg;
    triggerEgg(id);
    if (typeof onEgg === 'function') onEgg(id);
  }

  /* ---------- camera & controls ---------- */
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  let baseAz = 0.32, basePhi = 0.85, baseDist = 47;
  let azOff = 0, phiOff = 0, zoom = 1;
  let fly = null;
  const homeTarget = new THREE.Vector3(-3.8, 1.0, -1.5);
  let dragging = false, lastX = 0, lastY = 0, activePointer = null, downX = 0, downY = 0;

  function fitCamera() {
    const w = worldEl.clientWidth || window.innerWidth, h = worldEl.clientHeight || window.innerHeight;
    const aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const portrait = aspect < 0.82;
    baseAz = portrait ? 1.48 : 0.32;
    basePhi = portrait ? 0.95 : 0.85;
    if (portrait) homeTarget.set(-1.3, 1.1, 0.0);
    else homeTarget.set(-3.8, 1.0, -1.5);
    if (!fly) target.copy(homeTarget);
    const needW = portrait ? 23.5 : 44.5;
    baseDist = Math.max(portrait ? 60 : 42, needW / (2 * Math.tan(fovRad / 2) * aspect));
    worldEl.classList.toggle('is-portrait', portrait);
  }

  function updateCamera(dt = 0.016) {
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / fly.dur);
      const k = fly.t;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      target.lerpVectors(fly.fromTarget, fly.toTarget, e);
      azOff = fly.fromAz + (fly.toAz - fly.fromAz) * e;
      phiOff = fly.fromPhi + (fly.toPhi - fly.fromPhi) * e;
      zoom = fly.fromZoom + (fly.toZoom - fly.fromZoom) * e;
      if (k >= 1) fly = null;
    }
    const az = baseAz + azOff;
    const phi = THREE.MathUtils.clamp(basePhi + phiOff, 0.5, 1.2);
    const dist = baseDist * zoom;
    camera.position.set(
      target.x + dist * Math.sin(phi) * Math.sin(az),
      target.y + dist * Math.cos(phi),
      target.z + dist * Math.sin(phi) * Math.cos(az)
    );
    if (snowBoost > 0.02 && !reduceMotion) {
      const tNow = performance.now() * 0.001;
      camera.position.x += Math.sin(tNow * 31.0) * 0.055 * snowBoost;
      camera.position.y += Math.cos(tNow * 27.0) * 0.035 * snowBoost;
    }
    camera.lookAt(target);
  }

  const markerPositions = SITES.map((s) => new THREE.Vector3(s.x, terrainY(s.x, s.z) + s.my, s.z));
  const proj = new THREE.Vector3();
  function updatePins() {
    const w = worldEl.clientWidth, h = worldEl.clientHeight;
    for (let i = 0; i < pins.length && i < markerPositions.length; i++) {
      proj.copy(markerPositions[i]).project(camera);
      const x = (proj.x * 0.5 + 0.5) * w;
      const y = (-proj.y * 0.5 + 0.5) * h;
      pins[i].style.left = `${x.toFixed(1)}px`;
      pins[i].style.top = `${y.toFixed(1)}px`;
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fly = null;
    dragging = true; activePointer = e.pointerId; lastX = e.clientX; lastY = e.clientY; downX = e.clientX; downY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== activePointer) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx) * 1.2) return;
    azOff -= dx * 0.0045;
    phiOff += dy * 0.0025;
    azOff = THREE.MathUtils.clamp(azOff, -0.85, 0.85);
    phiOff = THREE.MathUtils.clamp(phiOff, -0.28, 0.28);
  });
  const endDrag = (e) => {
    const wasActive = e.pointerId === activePointer;
    const isTap = wasActive && e.type === 'pointerup' && Math.hypot(e.clientX - downX, e.clientY - downY) < 6;
    if (wasActive) { dragging = false; activePointer = null; }
    if (isTap) pickEgg(e);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); fly = null;
    zoom = THREE.MathUtils.clamp(zoom * (1 + e.deltaY * 0.0009), 0.68, 1.45);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { fly = null; azOff = 0; phiOff = 0; zoom = 1; });

  const TOUR_AZ = [0.24, -0.18, 0.12, -0.2, 0.16, 0.05, -0.18, 0.12];
  const TOUR_PHI = [-0.06, -0.1, -0.02, 0.03, -0.05, 0.06, -0.05, -0.02];
  function flyToPlace(index, ms = 1300) {
    const s = SITES[index];
    if (!s) return;
    fly = {
      t: 0, dur: Math.max(0.25, (reduceMotion ? 350 : ms) / 1000),
      fromTarget: target.clone(), toTarget: new THREE.Vector3(s.x, terrainY(s.x, s.z) + 0.9, s.z),
      fromAz: azOff, toAz: THREE.MathUtils.clamp(TOUR_AZ[index] || 0, -0.8, 0.8),
      fromPhi: phiOff, toPhi: THREE.MathUtils.clamp(TOUR_PHI[index] || 0, -0.25, 0.25),
      fromZoom: zoom, toZoom: 0.6
    };
  }
  function flyHome(ms = 900) {
    fly = {
      t: 0, dur: Math.max(0.25, (reduceMotion ? 350 : ms) / 1000),
      fromTarget: target.clone(), toTarget: homeTarget.clone(),
      fromAz: azOff, toAz: 0, fromPhi: phiOff, toPhi: 0, fromZoom: zoom, toZoom: 1
    };
  }
  window.addEventListener('resize', () => { fitCamera(); updateCamera(); });
  fitCamera();

  /* ---------- merge static meshes by material (draw-call optimization) ---------- */
  {
    scene.updateMatrixWorld(true);
    const dynamicRoots = new Set([boat, snowmanGroup, windmillBlades, lighthouseBeam].filter(Boolean));
    const isDynamicBranch = (obj) => {
      let p = obj;
      while (p) { if (dynamicRoots.has(p)) return true; p = p.parent; }
      return false;
    };
    const buckets = new Map();
    scene.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
      if (obj.userData && obj.userData.egg) return;
      if (isDynamicBranch(obj)) return;
      const mat = obj.material;
      if (!mat || Array.isArray(mat) || mat.transparent || mat.opacity < 1 || mat.depthWrite === false) return;
      if (obj.renderOrder) return;
      const attrs = Object.keys(obj.geometry.attributes).sort().join(',');
      if (!attrs) return;
      const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${attrs}|${obj.geometry.index ? 'i' : 'n'}`;
      if (!buckets.has(key)) buckets.set(key, { mat, cast: obj.castShadow, receive: obj.receiveShadow, items: [] });
      buckets.get(key).items.push(obj);
    });
    let mergedCount = 0, removedCount = 0;
    buckets.forEach((bucket) => {
      if (bucket.items.length < 2) return;
      const geoms = [];
      for (const mesh of bucket.items) {
        const g = mesh.geometry.clone();
        g.applyMatrix4(mesh.matrixWorld);
        geoms.push(g);
      }
      let merged = null;
      try { merged = mergeGeometries(geoms, false); } catch (err) { merged = null; }
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.cast; mesh.receiveShadow = bucket.receive; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      bucket.items.forEach((m) => { if (m.parent) m.parent.remove(m); });
      mergedCount++; removedCount += bucket.items.length - 1;
    });
    worldEl.dataset.merged = `${removedCount} meshes -> ${mergedCount} merged`;
  }

  /* ---------- freeze static matrices (game-style CPU optimization) ---------- */
  {
    scene.updateMatrixWorld(true);
    const dynamicRoots = new Set([boat, snowmanGroup, windmillBlades, lighthouseBeam].filter(Boolean));
    const isDynamicBranch = (obj) => {
      let p = obj;
      while (p) { if (dynamicRoots.has(p)) return true; p = p.parent; }
      return false;
    };
    scene.traverse((obj) => {
      if (!(obj.isMesh || obj.isSprite || obj.isLight)) return;
      if (isDynamicBranch(obj)) return;
      obj.matrixAutoUpdate = false;
    });
  }

  /* ---------- 冰晶唱片机：岛上的雪国电台 ---------- */
  function createIceRadio() {
    const g = new THREE.Group(); g.name = 'IceRadio';
    const px = 5.2, pz = 1.15, py = terrainY(px, pz);
    g.position.set(px, py, pz); g.rotation.y = -0.35;
    const ice = new THREE.MeshStandardMaterial({ color: 0xb9dcfb, roughness: 0.34, metalness: 0.05, emissive: 0x3e7dc4, emissiveIntensity: 0.22 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c1a26, roughness: 0.32, metalness: 0.45 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8b982, roughness: 0.36, metalness: 0.72, emissive: 0x5a3d1d, emissiveIntensity: 0.12 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x3d2e2d, roughness: 0.8 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f9ff, roughness: 0.65 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 0.3, 20), wood); base.position.y = 0.15; g.add(base);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.52, 0.12, 24), ice); deck.position.y = 0.35; g.add(deck);
    const snowLid = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.46, 0.07, 20), white); snowLid.position.y = 0.43; snowLid.scale.z = 0.72; g.add(snowLid);
    const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 36), dark); vinyl.position.set(0.05, 0.475, 0.02); g.add(vinyl);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 24), brass); label.position.copy(vinyl.position); label.position.y += 0.005; g.add(label);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 8), ice); spindle.position.set(0.05, 0.53, 0.02); g.add(spindle);
    // tone arm
    const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 12), brass); armBase.position.set(0.44, 0.52, -0.18); g.add(armBase);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.035), brass); arm.position.set(0.28, 0.60, -0.14); arm.rotation.y = 0.35; arm.rotation.z = 0.1; g.add(arm);
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 8), ice); needle.position.set(0.14, 0.55, -0.06); needle.rotation.x = 0.35; g.add(needle);
    // gramophone horn
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.37, 0.52, 28, 1, true), brass);
    horn.position.set(-0.28, 1.04, 0.02); horn.rotation.z = -0.95; horn.rotation.x = 0.12; g.add(horn);
    const hornInner = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.32, 0.48, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fb3e6, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false }));
    hornInner.position.copy(horn.position); hornInner.rotation.copy(horn.rotation); g.add(hornInner);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.44, 12), brass); neck.position.set(0.02, 0.63, 0); neck.rotation.z = 0.65; g.add(neck);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), white); cap.position.set(-0.15, 0.51, 0); cap.scale.y = 0.45; g.add(cap);
    const noteMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.85 });
    const note1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), noteMat); note1.position.set(-0.62, 1.12, 0.08); g.add(note1);
    const note2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), noteMat); note2.position.set(-0.78, 1.3, -0.04); g.add(note2);
    addGlow(g, -0.28, 1.06, 0.02, 2.0, 0xbfe3ff, 0.28);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    scene.add(g);
    return { group: g, vinyl, label, horn, hornInner, note1, note2, hitMeshes: [base, deck, vinyl, horn, arm, armBase, cap] };
  }
  iceRadio = createIceRadio();
  function tryRadioTap(e) {
    if (!iceRadio) return false;
    const rect = canvas.getBoundingClientRect();
    tapVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    tapVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(tapVec, camera);
    const hits = raycaster.intersectObjects(iceRadio.hitMeshes, false);
    if (!hits.length) return false;
    if (typeof onRadioToggle === 'function') onRadioToggle();
    return true;
  }
  function updateIceRadio(t, dt) {
    if (!iceRadio) return;
    const au = window.__winterAudio;
    const on = !!(au && au.active);
    const bass = au && Number.isFinite(au.bass) ? au.bass : 0;
    iceRadio.vinyl.rotation.y += dt * (on ? (0.9 + bass * 5.5) : 0.10);
    iceRadio.label.rotation.y = iceRadio.vinyl.rotation.y;
    const pulse = on ? 1 + Math.sin(t * 6.0) * 0.015 + bass * 0.04 : 1;
    iceRadio.horn.scale.setScalar(pulse);
    iceRadio.hornInner.scale.setScalar(pulse * 1.01);
    iceRadio.note1.position.y = 1.12 + Math.sin(t * (on ? 2.4 : 0.9)) * 0.05;
    iceRadio.note2.position.y = 1.30 + Math.sin(t * (on ? 2.4 : 0.9) + 1.1) * 0.06;
    iceRadio.note1.rotation.y += dt * (on ? 1.6 : 0.4);
    iceRadio.note2.rotation.y -= dt * (on ? 1.3 : 0.3);
    iceRadio.note1.material.opacity = iceRadio.note2.material.opacity = on ? 1 : 0.65;
    iceRadio.horn.material.emissiveIntensity = on ? 0.15 + bass * 0.25 : 0.12;
  }

  /* ---------- 雪国守夜灯：共用的夜空灯海 ---------- */
  const LAMP_MAX = 640;
  const LAMP_OLD = [
    { x: -17.0, y: 11.2, z: -4.6, s: 2.7, tone: 0, phase: 0.3 },
    { x: -10.4, y: 14.2, z: 5.2, s: 2.3, tone: 1, phase: 1.4 },
    { x: -2.4, y: 10.4, z: -8.6, s: 2.9, tone: 0, phase: 2.2 },
    { x: 5.5, y: 13.6, z: -5.4, s: 2.4, tone: 0, phase: 3.1 },
    { x: 11.6, y: 10.6, z: 3.4, s: 2.5, tone: 1, phase: 4.3 },
    { x: 3.0, y: 15.6, z: 5.4, s: 2.3, tone: 0, phase: 5.2 },
    { x: -8.4, y: 9.2, z: 8.4, s: 2.4, tone: 2, phase: 0.9 },
    { x: 13.2, y: 14.4, z: -8.2, s: 2.2, tone: 0, phase: 2.8 }
  ];
  const LAMP_TONE_COLORS = [[1.0, 0.68, 0.34], [0.45, 0.74, 1.0], [1.0, 0.54, 0.74]];
  let lanternMeta = [];
  let lanternFx = [], lanternFlashes = [];
  const lampPos = new Float32Array(LAMP_MAX * 3);
  const lampCol = new Float32Array(LAMP_MAX * 3);
  const lampSize = new Float32Array(LAMP_MAX);
  const lampPhase = new Float32Array(LAMP_MAX);
  const lampBright = new Float32Array(LAMP_MAX);
  const lampRing = new Float32Array(LAMP_MAX);
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
  lampGeo.setAttribute('aColor', new THREE.BufferAttribute(lampCol, 3));
  lampGeo.setAttribute('aSize', new THREE.BufferAttribute(lampSize, 1));
  lampGeo.setAttribute('aPhase', new THREE.BufferAttribute(lampPhase, 1));
  lampGeo.setAttribute('aBright', new THREE.BufferAttribute(lampBright, 1));
  lampGeo.setAttribute('aRing', new THREE.BufferAttribute(lampRing, 1));
  lampGeo.setDrawRange(0, 0);
  const lampMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 420 } },
    vertexShader: `
      uniform float uTime;
      uniform float uScale;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aBright;
      attribute float aRing;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vBright;
      varying float vRing;
      varying float vTime;
      varying float vPhase;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.34 + aPhase) * 0.32;
        p.x += cos(uTime * 0.27 + aPhase * 1.7) * 0.22;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.78 + 0.22 * sin(uTime * 1.05 + aPhase * 2.3);
        float sz = clamp(aSize * uScale / max(12.0, -mv.z), 2.0, 96.0);
        gl_PointSize = sz * (0.86 + 0.14 * tw);
        vColor = aColor;
        vTwinkle = tw;
        vBright = aBright;
        vRing = aRing;
        vTime = uTime;
        vPhase = aPhase;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vBright;
      varying float vRing;
      varying float vTime;
      varying float vPhase;
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float d = length(p);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.055, d);
        float halo = smoothstep(0.5, 0.16, d);
        float edge = pow(max(0.0, 1.0 - d * 2.0), 2.0);
        vec3 col = vColor * (0.42 * halo + 1.18 * core + 0.25 * edge);
        float a = clamp(0.32 * halo + 0.9 * core, 0.0, 1.0) * vTwinkle * vBright;
        float rr = smoothstep(0.055, 0.0, abs(d - 0.405));
        rr *= 0.56 + 0.44 * sin(vTime * 2.2 + vPhase);
        rr *= vRing;
        col += vec3(1.0, 0.91, 0.78) * rr * 0.95;
        a = max(a, rr * 0.82);
        gl_FragColor = vec4(col * vTwinkle * vBright, a);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending
  });
  const lampPoints = new THREE.Points(lampGeo, lampMat);
  lampPoints.frustumCulled = false; lampPoints.renderOrder = 6;
  scene.add(lampPoints);

  function tryLanternTap(e) {
    if (!lanternMeta.length || !lampPos) return false;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX, py = e.clientY;
    const p = new THREE.Vector3();
    let best = null, bestD = Infinity;
    for (let k = 0; k < lanternMeta.length; k++) {
      const m = lanternMeta[k]; if (!m) continue;
      p.set(lampPos[k * 3], lampPos[k * 3 + 1], lampPos[k * 3 + 2]).project(camera);
      if (p.z < -1 || p.z > 1) continue;
      const sx = rect.left + (p.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-p.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - px, sy - py);
      const hitR = rect.width < 700 ? 26 : 38;
      if (d < hitR && d < bestD) { bestD = d; best = m; }
    }
    if (!best) return false;
    if (typeof onLanternTap === 'function') onLanternTap(best);
    return true;
  }

  function saveLanternEventSample(mode) {
    const raw = [];
    if (mode === '0101') {
      const cv = document.createElement('canvas'); cv.width = 540; cv.height = 172;
      const c = cv.getContext('2d');
      c.font = '800 150px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.fillText('0101', 270, 92);
      const d = c.getImageData(0, 0, cv.width, cv.height).data;
      for (let y = 0; y < cv.height; y += 5) for (let x = 0; x < cv.width; x += 5) {
        if (d[(y * cv.width + x) * 4 + 3] > 100) raw.push([x, y]);
      }
      if (raw.length > 540) {
        const out = [], stride = raw.length / 540;
        for (let k = 0; k < 540; k++) out.push(raw[Math.floor(k * stride)]);
        raw.length = 0; for (const v of out) raw.push(v);
      }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of raw) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, rx = Math.max(1, (maxX - minX) / 2), ry = Math.max(1, (maxY - minY) / 2);
      const pts = raw.map(([x, y]) => [(x - cx) / rx, -(y - cy) / ry]);
      return { pts, aspect: (maxX - minX) / Math.max(1, maxY - minY) };
    }
    const pts = [[0, 0]];
    for (let a = 0; a < 6; a++) {
      const ang = a * Math.PI / 3;
      for (let r = 0.12; r <= 1.0001; r += 0.04) pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
      for (const br of [0.28, 0.45, 0.62, 0.79]) for (const side of [-1, 1]) {
        const ba = ang + side * Math.PI / 3;
        for (let l = 0.05; l <= 0.2; l += 0.04) pts.push([Math.cos(ang) * br + Math.cos(ba) * l, Math.sin(ang) * br + Math.sin(ba) * l]);
      }
    }
    return { pts, aspect: 1 };
  }
  function lanternEventLayout(mode, aspect) {
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const vw = Math.max(320, window.innerWidth), vh = Math.max(480, window.innerHeight);
    const portrait = vw < 760;
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const D = portrait ? 32 : 24;
    const ppu = vh / (2 * Math.tan(fov / 2) * D);
    let wPx, hPx, ndcX, ndcY;
    if (mode === '0101') {
      wPx = portrait ? Math.min(vw * 0.84, 320) : Math.min(vw * 0.38, 520);
      hPx = wPx / Math.max(2.2, aspect);
      ndcX = portrait ? 0 : 0.22;
      ndcY = portrait ? 0.19 : 0.52;
    } else {
      const size = portrait ? Math.min(vw * 0.58, 230) : Math.min(vh * 0.34, 310);
      wPx = size; hPx = size;
      ndcX = portrait ? 0 : 0.2;
      ndcY = portrait ? 0.25 : 0.5;
    }
    const anchor = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
    const dir = anchor.sub(camera.position).normalize();
    const center = camera.position.clone().add(dir.multiplyScalar(D));
    return { right, up, w: wPx / ppu, h: hPx / ppu, center };
  }

  function setLanterns(list, stats, ownId) {
    let i = 0;
    lanternMeta = [];
    const writeLamp = (x, y, z, tone, size, phase, bright, meta, ring = 0) => {
      if (i >= LAMP_MAX) return;
      const c = LAMP_TONE_COLORS[Math.max(0, Math.min(2, Number(tone) || 0))];
      lampPos[i * 3] = x; lampPos[i * 3 + 1] = y; lampPos[i * 3 + 2] = z;
      lampCol[i * 3] = c[0]; lampCol[i * 3 + 1] = c[1]; lampCol[i * 3 + 2] = c[2];
      lampSize[i] = size; lampPhase[i] = phase; lampBright[i] = bright; lampRing[i] = ring;
      lanternMeta.push(meta);
      i++;
    };
    const arr = Array.isArray(list) ? list : [];
    const mine = ownId || '';
    const eventMode = stats && (stats.event === '0101' || stats.event === 'snowflake') ? stats.event : '';
    const addUser = (l, x, y, z, sizeScale) => {
      const lit = l.litToday === true;
      const days = Math.max(0, Number(l.light_days) || 0);
      const own = !!mine && l.lamp_id === mine;
      const seed = Number(l.seed) || 0;
      const size = (1.8 + Math.min(1.5, days * 0.045)) * (lit ? 1.0 : 0.86) * (own ? 1.18 : 1) * sizeScale;
      const bright = (lit ? 1.0 : 0.36 + Math.min(0.2, days * 0.012)) * (own ? 1.16 : 1);
      writeLamp(x, y, z, l.tone, size, (seed % 6283) / 1000, bright, {
        old: false, own, lamp_id: l.lamp_id, name: l.name, tone: l.tone,
        light_days: days, streak: Number(l.streak) || 0, message: l.message || '', litToday: lit
      }, own ? 1 : 0);
    };
    if (eventMode) {
      const sample = saveLanternEventSample(eventMode);
      const layout = lanternEventLayout(eventMode, sample.aspect);
      const targets = sample.pts.map(([u, v]) => ({
        x: layout.center.x + layout.right.x * u * layout.w / 2 + layout.up.x * v * layout.h / 2,
        y: layout.center.y + layout.right.y * u * layout.w / 2 + layout.up.y * v * layout.h / 2,
        z: layout.center.z + layout.right.z * u * layout.w / 2 + layout.up.z * v * layout.h / 2
      }));
      if (targets.length) {
        let p = 0;
        for (const l of LAMP_OLD) {
          const t = targets[p % targets.length];
          writeLamp(t.x, t.y, t.z, l.tone, l.s * 1.02, l.phase, 0.95, { old: true, name: '雪国的旧灯' }, 0);
          p++;
        }
        for (const l of arr) {
          if (i >= LAMP_MAX) break;
          let t;
          if (p < targets.length) t = targets[p];
          else {
            const k = p - targets.length, ang = k * 2.399, rr = 1.16 + (k % 4) * 0.12;
            t = {
              x: layout.center.x + layout.right.x * Math.cos(ang) * rr * layout.w / 2 + layout.up.x * Math.sin(ang) * rr * layout.h / 2,
              y: layout.center.y + layout.right.y * Math.cos(ang) * rr * layout.w / 2 + layout.up.y * Math.sin(ang) * rr * layout.h / 2,
              z: layout.center.z + layout.right.z * Math.cos(ang) * rr * layout.w / 2 + layout.up.z * Math.sin(ang) * rr * layout.h / 2
            };
          }
          addUser(l, t.x, t.y, t.z, 1.1);
          p++;
        }
        while (p < targets.length && i < LAMP_MAX) {
          const t = targets[p], k = p;
          writeLamp(t.x, t.y, t.z, k % 4 === 0 ? 0 : 1, 1.05 + (k % 5) * 0.07, (k * 2.399) % 6.283, 0.5 + (k % 3) * 0.035, { old: true, stardust: true, name: '雪国的旧灯' }, 0);
          p++;
        }
        lanternGlow = Math.min(1, 0.45 + Math.min(0.35, arr.length / 60) + 0.15);
      }
    } else {
      for (const l of LAMP_OLD) writeLamp(l.x, l.y, l.z, l.tone, l.s, l.phase, 0.82, { old: true, name: '雪国的旧灯' });
      for (const l of arr) {
        if (i >= LAMP_MAX) break;
        const x = Number(l.x), y = Number(l.y), z = Number(l.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        addUser(l, x, y, z, 1.0);
      }
      const today = Math.max(0, Number(stats && stats.today) || 0);
      const total = Math.max(0, Number(stats && stats.total) || 0);
      lanternGlow = Math.min(1, 0.06 + Math.min(0.55, today / 32) + Math.min(0.4, Math.log10(1 + total) * 0.18));
    }
    lampGeo.setDrawRange(0, i);
    for (const k of ['position', 'aColor', 'aSize', 'aPhase', 'aBright', 'aRing']) {
      const attr = lampGeo.attributes[k]; if (attr) attr.needsUpdate = true;
    }
    lampMat.depthTest = !eventMode;
    lampMat.needsUpdate = true;
  }
  setLanterns([], { today: 0, total: 0 });

  function lanternCurve(out, fx, e) {
    const a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
    out.set(a * fx.start.x + b * fx.ctrl.x + c * fx.target.x, a * fx.start.y + b * fx.ctrl.y + c * fx.target.y, a * fx.start.z + b * fx.ctrl.z + c * fx.target.z);
  }
  function lanternAscend(lampId) {
    if (!lampId || !lampGeo) return false;
    const idx = lanternMeta.findIndex((m) => m && !m.old && m.lamp_id === lampId);
    if (idx < 0) return false;
    const tone = Math.max(0, Math.min(2, Number(lanternMeta[idx].tone) || 0));
    const raw = LAMP_TONE_COLORS[tone];
    const color = new THREE.Color(raw[0], raw[1], raw[2]);
    const start = new THREE.Vector3(PLAZA.x, terrainY(PLAZA.x, PLAZA.z) + 1.7, PLAZA.z);
    const target = new THREE.Vector3(lampPos[idx * 3], lampPos[idx * 3 + 1], lampPos[idx * 3 + 2]);
    const ctrl = start.clone().lerp(target, 0.46); ctrl.y += 5.2; ctrl.x += (Math.random() - 0.5) * 2.4; ctrl.z += (Math.random() - 0.5) * 1.5;
    const headMat = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const head = new THREE.Sprite(headMat); head.position.copy(start); head.scale.setScalar(1.5); scene.add(head);
    const trail = [];
    for (let j = 0; j < 7; j++) {
      const tm = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const sp = new THREE.Sprite(tm); sp.scale.setScalar(1.05 * (1 - j / 9)); scene.add(sp); trail.push(sp);
    }
    lanternFx.push({ start, ctrl, target, head, trail, color, age: 0, dur: 1.5 });
    return true;
  }
  function updateLanternFx(dt) {
    if (!lanternFx.length && !lanternFlashes.length) return;
    const p = new THREE.Vector3();
    for (let i = lanternFx.length - 1; i >= 0; i--) {
      const fx = lanternFx[i]; fx.age += dt;
      const k = Math.min(1, fx.age / fx.dur), e = k * k * (3 - 2 * k);
      lanternCurve(p, fx, e); fx.head.position.copy(p);
      fx.head.scale.setScalar(1.5 * (1 - 0.25 * e)); fx.head.material.opacity = 1 - 0.25 * e;
      for (let j = 0; j < fx.trail.length; j++) {
        const e2 = Math.max(0, e - (j + 1) * 0.04);
        lanternCurve(p, fx, e2); fx.trail[j].position.copy(p);
        fx.trail[j].material.opacity = 0.46 * (1 - j / 8) * (0.3 + 0.7 * Math.min(1, k * 10));
      }
      if (k >= 1) {
        scene.remove(fx.head); fx.head.material.dispose();
        for (const sp of fx.trail) { scene.remove(sp); sp.material.dispose(); }
        const fm = new THREE.SpriteMaterial({ map: glowTex, color: fx.color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        const flash = new THREE.Sprite(fm); flash.position.copy(fx.target); flash.scale.setScalar(1.0); scene.add(flash);
        lanternFlashes.push({ sprite: flash, age: 0, dur: 1.0 });
        lanternFx.splice(i, 1);
      }
    }
    for (let i = lanternFlashes.length - 1; i >= 0; i--) {
      const f = lanternFlashes[i]; f.age += dt;
      const k = Math.min(1, f.age / f.dur);
      f.sprite.scale.setScalar(1.0 + 4.2 * k);
      f.sprite.material.opacity = Math.pow(1 - k, 1.5);
      if (k >= 1) { scene.remove(f.sprite); f.sprite.material.dispose(); lanternFlashes.splice(i, 1); }
    }
  }

  /* ---------- Christmas sky: shooting stars ---------- */
  const meteorNdcV = new THREE.Vector3();
  const METEOR_DIST = 90; // well behind the island so buildings/trees occlude it instead of it drawing over them
  const METEOR_SCALE = METEOR_DIST / 40;
  function meteorScreenPoint(nx, ny, dist) {
    meteorNdcV.set(nx, ny, 0.5).unproject(camera);
    meteorNdcV.sub(camera.position).normalize();
    return camera.position.clone().addScaledVector(meteorNdcV, dist);
  }
  function spawnMeteor() {
    if (meteorPool.some((x) => x.active)) return;
    const m = meteorPool.find((x) => !x.active); if (!m) return;
    m.bright = Math.random() < 0.22;
    m.active = true;
    m.maxLife = (m.bright ? 8.2 : 7.2) + Math.random() * (m.bright ? 1.4 : 1.4);
    m.life = m.maxLife;
    const aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
    const angle = THREE.MathUtils.degToRad(19 + Math.random() * 3); // 19–22° diagonal
    const startX = -1.12;
    const endX = 1.12; // full width
    const startY = 1.12 + Math.random() * 0.06; // starts above the top edge — from the sky
    const dropY = (endX - startX) * aspect * Math.tan(angle);
    // Keep the path in screen space. Every frame it is re-projected through the current camera,
    // so orbiting / zooming / flying to a place never makes the streak drift or cross the island oddly.
    m.sx = startX; m.sy = startY; m.ex = endX; m.ey = startY - dropY;
    m.trailFactor = m.bright ? 0.38 : 0.30;
    m.scaleY = (m.bright ? 0.85 : 0.68) * METEOR_SCALE;
    m.start.copy(meteorScreenPoint(startX, startY, METEOR_DIST));
    m.end.copy(meteorScreenPoint(endX, startY - dropY, METEOR_DIST));
    m.dir.copy(m.end).sub(m.start).normalize();
    const pathLen = m.start.distanceTo(m.end);
    m.trailLen = pathLen * m.trailFactor;
    m.sprite.scale.set(m.trailLen, m.scaleY, 1);
    m.glow.scale.setScalar((m.bright ? 0.85 : 0.62) * METEOR_SCALE);
    m.flare.scale.setScalar((m.bright ? 0.85 : 0.62) * METEOR_SCALE);
    m.glow.position.copy(m.start);
    m.flare.position.copy(m.start);
    m.sprite.position.copy(m.start).addScaledVector(m.dir, -m.trailLen * 0.5);
    m.sprite.material.opacity = 0; m.glow.material.opacity = 0; m.flare.material.opacity = 0;
    m.sprite.visible = true; m.glow.visible = true; m.flare.visible = true;
  }
  (() => {
    const makeTrailTex = () => {
      const W = 1024, H = 96;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      // narrower soft halo, continuous into the tail
      const halo = g.createLinearGradient(0, 0, W, 0);
      halo.addColorStop(0, 'rgba(110,155,255,0)');
      halo.addColorStop(0.35, 'rgba(125,170,255,.018)');
      halo.addColorStop(0.62, 'rgba(150,190,255,.05)');
      halo.addColorStop(0.84, 'rgba(180,212,255,.105)');
      halo.addColorStop(0.95, 'rgba(215,235,255,.22)');
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.filter = 'blur(3.5px)'; g.fillStyle = halo;
      g.beginPath();
      g.moveTo(0, 48);
      g.quadraticCurveTo(560, 45, 905, 30);
      g.quadraticCurveTo(975, 43, 982, 48);
      g.quadraticCurveTo(975, 53, 905, 66);
      g.quadraticCurveTo(560, 51, 0, 48);
      g.closePath(); g.fill(); g.restore();
      // sharp thin core, smooth gradient from transparent tail to head
      const core = g.createLinearGradient(0, 0, W, 0);
      core.addColorStop(0, 'rgba(175,205,255,0)');
      core.addColorStop(0.22, 'rgba(185,215,255,.10)');
      core.addColorStop(0.48, 'rgba(212,232,255,.34)');
      core.addColorStop(0.72, 'rgba(242,249,255,.76)');
      core.addColorStop(0.91, 'rgba(255,255,255,.98)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.filter = 'blur(0.55px)'; g.fillStyle = core;
      g.beginPath();
      g.moveTo(22, 48);
      g.quadraticCurveTo(560, 46.6, 932, 45.7);
      g.quadraticCurveTo(956, 48, 932, 50.3);
      g.quadraticCurveTo(560, 49.4, 22, 48);
      g.closePath(); g.fill(); g.restore();
      // tiny bright head, soft not blown out
      const hx = 940, hy = 48;
      const head = g.createRadialGradient(hx, hy, 0, hx, hy, 26);
      head.addColorStop(0, 'rgba(255,255,255,.96)');
      head.addColorStop(0.18, 'rgba(236,245,255,.72)');
      head.addColorStop(0.48, 'rgba(175,210,255,.16)');
      head.addColorStop(1, 'rgba(120,170,255,0)');
      g.fillStyle = head; g.beginPath(); g.arc(hx, hy, 26, 0, Math.PI * 2); g.fill();
      const dot = g.createRadialGradient(hx, hy, 0, hx, hy, 7);
      dot.addColorStop(0, 'rgba(255,255,255,1)'); dot.addColorStop(0.55, 'rgba(255,255,255,.80)'); dot.addColorStop(1, 'rgba(205,230,255,0)');
      g.fillStyle = dot; g.beginPath(); g.arc(hx, hy, 7, 0, Math.PI * 2); g.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const trailTex = makeTrailTex();
    const makeCoolGlow = () => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.22, 'rgba(215,235,255,.55)'); gr.addColorStop(0.55, 'rgba(150,195,255,.14)'); gr.addColorStop(1, 'rgba(100,155,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const coolGlowTex = makeCoolGlow();
    const makeFlareTex = () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); const cx = 128, cy = 128;
      g.save(); g.filter = 'blur(1px)';
      const ray = (len, hw, rot, alpha) => {
        g.save(); g.translate(cx, cy); g.rotate(rot);
        const gr = g.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
        gr.addColorStop(0.28, `rgba(220,238,255,${(alpha * 0.52).toFixed(3)})`);
        gr.addColorStop(1, 'rgba(140,190,255,0)');
        g.fillStyle = gr; g.beginPath();
        g.moveTo(0, -hw); g.quadraticCurveTo(len * 0.45, -hw * 0.22, len, 0);
        g.quadraticCurveTo(len * 0.45, hw * 0.22, 0, hw); g.closePath(); g.fill();
        g.restore();
      };
      ray(108, 2.4, 0, 0.62); ray(108, 2.4, Math.PI, 0.62);
      ray(54, 1.8, Math.PI / 2, 0.36); ray(54, 1.8, -Math.PI / 2, 0.36);
      g.restore();
      const core = g.createRadialGradient(cx, cy, 0, cx, cy, 10);
      core.addColorStop(0, 'rgba(255,255,255,.92)'); core.addColorStop(0.4, 'rgba(235,245,255,.42)'); core.addColorStop(1, 'rgba(160,205,255,0)');
      g.fillStyle = core; g.beginPath(); g.arc(cx, cy, 10, 0, Math.PI * 2); g.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const flareTex = makeFlareTex();
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.SpriteMaterial({ map: trailTex, color: 0xdcebff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: true });
      const sp = new THREE.Sprite(mat); sp.visible = false; sp.scale.set(10, 1.5, 1); sp.renderOrder = 6; scene.add(sp);
      const glowMat2 = new THREE.SpriteMaterial({ map: coolGlowTex, color: 0xd9e9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: true });
      const glow = new THREE.Sprite(glowMat2); glow.visible = false; glow.renderOrder = 5; scene.add(glow);
      const flareMat = new THREE.SpriteMaterial({ map: flareTex, color: 0xe4f0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: true });
      const flare = new THREE.Sprite(flareMat); flare.visible = false; flare.renderOrder = 7; scene.add(flare);
      meteorPool.push({ sprite: sp, glow, flare, start: new THREE.Vector3(), end: new THREE.Vector3(), active: false, life: 0, maxLife: 1, dir: new THREE.Vector3(), bright: false, trailLen: 10 });
    }

  })();

  const meteorScratchA = new THREE.Vector3(), meteorScratchB = new THREE.Vector3();

  function updateChristmasSky(t, dt) {
    if (reduceMotion) {
      for (const m of meteorPool) { m.active = false; [m.sprite, m.glow, m.flare].forEach((o) => { if (o) o.visible = false; }); }
      return;
    }
    nextMeteorAt -= dt;
    if (nextMeteorAt <= 0) { spawnMeteor(); nextMeteorAt = 8 + Math.random() * 8; }
    for (const m of meteorPool) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) { m.active = false; m.sprite.visible = false; m.glow.visible = false; m.flare.visible = false; continue; }
      const u = 1 - m.life / m.maxLife;
      // gentle ease-in-out sine: slow graceful sweep across the whole screen
      const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
      // re-project the stored screen-space path through the live camera every frame
      m.start.copy(meteorScreenPoint(m.sx, m.sy, METEOR_DIST));
      m.end.copy(meteorScreenPoint(m.ex, m.ey, METEOR_DIST));
      m.dir.copy(m.end).sub(m.start).normalize();
      const pathLen = m.start.distanceTo(m.end);
      m.trailLen = pathLen * m.trailFactor;
      m.sprite.scale.x = m.trailLen;
      m.glow.position.copy(m.start).lerp(m.end, e);
      m.flare.position.copy(m.glow.position);
      m.sprite.position.copy(m.glow.position).addScaledVector(m.dir, -m.trailLen * 0.5);
      const fadeIn = Math.min(1, u / 0.14);
      const fadeOut = Math.max(0, 1 - Math.max(0, (u - 0.22) / 0.78));
      const fade = fadeIn * Math.pow(fadeOut, 1.12);
      const shimmer = 0.97 + 0.03 * Math.sin(u * Math.PI * 10);
      m.sprite.material.opacity = fade * (m.bright ? 0.96 : 0.84) * shimmer;
      m.glow.material.opacity = fade * (m.bright ? 0.46 : 0.32);
      m.flare.material.opacity = fade * (m.bright ? 0.50 : 0.36);
      meteorScratchA.copy(m.glow.position).project(camera);
      meteorScratchB.copy(m.glow.position).addScaledVector(m.dir, 0.12).project(camera);
      const rot = Math.atan2(
        (meteorScratchB.y - meteorScratchA.y) * canvas.clientHeight,
        (meteorScratchB.x - meteorScratchA.x) * canvas.clientWidth
      );
      m.sprite.material.rotation = rot;
      m.flare.material.rotation = rot;
      const pulse = 1 + Math.sin(u * Math.PI) * 0.04;
      m.flare.scale.setScalar((m.bright ? 0.85 : 0.62) * METEOR_SCALE * pulse);
    }
  }

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }, { threshold: 0 }).observe(worldEl);
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); contextLost = true; worldEl.classList.remove('has-3d');
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false; firstFrame = true; renderer.shadowMap.needsUpdate = true; worldEl.classList.add('has-3d');
  }, false);

  let firstFrame = true;
  let nextRenderAt = 0;
  let lastPerfAt = 0, perfFrames = 0, perfSpan = 0, measuredFps = 60;
  function animate(now) {
    requestAnimationFrame(animate);
    if (contextLost || document.hidden || !visible || document.body.classList.contains('is-locked')) return;
    if (now < nextRenderAt) return;
    nextRenderAt += 16.666;
    if (nextRenderAt < now) nextRenderAt = now + 16.666;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    waterUniforms.uTime.value = t;
    // snow
    snowBoost = Math.max(0, snowBoost - dt * 0.7);
    if (!reduceMotion) {
      const snowSpeed = 1 + snowBoost * 7;
      const arr = snowGeo.attributes.position.array;
      for (let i = 0; i < snowCount; i++) {
        arr[i * 3 + 1] -= snowVel[i] * dt * 1.1 * snowSpeed;
        arr[i * 3] += (Math.sin(t * 0.6 + i) * 0.12 + Math.sin(t * 2.2 + i * 0.7) * snowBoost * 0.9) * dt * (1 + snowBoost * 2.5);
        arr[i * 3 + 2] += Math.cos(t * 1.7 + i * 0.9) * dt * 0.15 * snowBoost;
        if (arr[i * 3 + 1] < 0) { arr[i * 3 + 1] = 14; arr[i * 3] = -24 + Math.random() * 48; arr[i * 3 + 2] = -14 + Math.random() * 28; }
      }
      snowGeo.attributes.position.needsUpdate = true;
      snowPoints.material.opacity = 0.8 + snowBoost * 0.18;
    }
    boat.position.y = 0.02 + Math.sin(t * 0.9) * 0.045;
    boat.rotation.z = Math.sin(t * 0.7) * 0.03;
    // egg animations
    treeBoost = Math.max(0, treeBoost - dt * 0.55);
    snowmanBoost = Math.max(0, snowmanBoost - dt * 0.7);
    stageBoost = Math.max(0, stageBoost - dt * 0.55);
    lighthouseBoost = Math.max(0, lighthouseBoost - dt * 0.55);
    windmillBoost = Math.max(0, windmillBoost - dt * 0.6);
    if (treeLight) treeLight.intensity = 20 + treeBoost * 40;
    if (snowmanGroup) snowmanGroup.rotation.y = Math.sin(t * 10) * 0.38 * snowmanBoost;
    if (warmLights[0]) warmLights[0].intensity = 18 + stageBoost * 40;
    if (lighthouseBeam) lighthouseBeam.rotation.y += dt * (0.38 + lighthouseBoost * 2.6);
    if (windmillBlades) windmillBlades.rotation.z += dt * (0.75 + windmillBoost * 9);
    // audio-reactive island: bass drives snow flurry + tree lights while 雪国电台 plays
    const audioState = window.__winterAudio;
    if (audioState && audioState.active) {
      const bassNow = Number.isFinite(audioState.bass) ? audioState.bass : 0;
      snowBoost = Math.max(snowBoost, 0.08 + bassNow * 0.85);
      if (treeLight) treeLight.intensity = Math.max(treeLight.intensity, 20 + bassNow * 34);
    }
    if (lampMat) {
      lampMat.uniforms.uTime.value = t;
      lampMat.uniforms.uScale.value = renderer.domElement.height * 0.5;
      if (treeLight && lanternGlow > 0.01) treeLight.intensity = Math.max(treeLight.intensity, 20 + lanternGlow * 22);
    }
    updateLanternFx(dt);
    updateIceRadio(t, dt);
    updateChristmasSky(t, dt);
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.life -= dt * 0.85;
      if (b.life <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); continue; }
      const bArr = b.pts.geometry.attributes.position.array;
      for (let j = 0; j < b.vel.length; j++) {
        const v = b.vel[j];
        bArr[j * 3] += v.x * dt; bArr[j * 3 + 1] += v.y * dt; bArr[j * 3 + 2] += v.z * dt;
        v.y -= dt * 2.2; v.multiplyScalar(1 - dt * 0.6);
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, b.life);
    }
    foamRings.forEach((ring, i) => { ring.material.opacity = 0.18 + Math.sin(t * 0.9 + i * 1.7) * 0.045; });
    updateCamera(dt);
    if (firstFrame) { renderer.shadowMap.needsUpdate = true; firstFrame = false; }
    renderer.render(scene, camera);
    updatePins();
    // adaptive resolution (game-style dynamic scaling)
    if (lastPerfAt) {
      perfSpan += now - lastPerfAt; perfFrames += 1;
      if (perfFrames >= 90) {
        const avg = perfSpan / perfFrames; measuredFps = Math.round(1000 / avg);
        perfSpan = 0; perfFrames = 0;
        const cur = renderer.getPixelRatio();
        if (avg > 22 && cur > 0.9) renderer.setPixelRatio(Math.max(0.9, cur - 0.15));
        else if (avg < 18 && cur < pixelCap - 0.01) renderer.setPixelRatio(Math.min(pixelCap, cur + 0.1));
      }
    }
    lastPerfAt = now;
  }

  // initial render then reveal
  updateCamera();
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  updatePins();
  if (typeof onReady === 'function') onReady();
  animate();

  const MOOD_PALETTES = {
    snow: { moon: 0xd7e9ff, sky: 0x86b7dc, ground: 0x091722, ambient: 0x24425c, tint: [1, 1, 1], exposure: 1.06 },
    spark: { moon: 0xffcf9e, sky: 0xd9a077, ground: 0x2b1212, ambient: 0x4a2a22, tint: [1.22, 0.9, 0.62], exposure: 1.1 },
    blue: { moon: 0xb8dcff, sky: 0x86b3e6, ground: 0x07131f, ambient: 0x1e3a5a, tint: [0.78, 0.95, 1.25], exposure: 1.07 },
    saddle: { moon: 0xffc5da, sky: 0xc794b8, ground: 0x1c0d1c, ambient: 0x40223c, tint: [1.15, 0.82, 1.05], exposure: 1.08 }
  };
  function setMood(mood) {
    const m = MOOD_PALETTES[mood] || MOOD_PALETTES.snow;
    moonLight.color.setHex(m.moon);
    hemi.color.setHex(m.sky);
    hemi.groundColor.setHex(m.ground);
    ambient.color.setHex(m.ambient);
    waterUniforms.uTint.value.set(m.tint[0], m.tint[1], m.tint[2]);
    renderer.toneMappingExposure = m.exposure;
  }

  if (new URLSearchParams(window.location.search).has('debug')) {
    window.__winterStats = () => ({
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points,
      pixelRatio: renderer.getPixelRatio(), pixelCap, fps: measuredFps, snowCount,
      shadow: moonLight.shadow.mapSize.x, contextLost, meteors: meteorPool.filter((m) => m.active).length
    });
    window.__winterMeteorScreen = () => {
      const m = meteorPool.find((x) => x.active);
      if (!m) return null;
      const v = new THREE.Vector3(); m.glow.getWorldPosition(v); v.project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: Math.round(rect.left + (v.x * 0.5 + 0.5) * rect.width), y: Math.round(rect.top + (-v.y * 0.5 + 0.5) * rect.height), dirY: Number((m.dir.y || 0).toFixed(2)) };
    };
    window.__winterProject = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: Math.round(rect.left + (v.x * 0.5 + 0.5) * rect.width), y: Math.round(rect.top + (-v.y * 0.5 + 0.5) * rect.height), z: Number(v.z.toFixed(3)) };
    };
    window.__winterRayTest = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      tapVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      tapVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(tapVec, camera);
      const eggs = raycaster.intersectObjects(eggHits, false).map((h) => h.object.userData.egg);
      return { eggs };
    };
  }

  return {
    zoomBy(f) { zoom = THREE.MathUtils.clamp(zoom * f, 0.68, 1.45); },
    reset() { fly = null; azOff = 0; phiOff = 0; zoom = 1; target.copy(homeTarget); },
    shakeSnow() { snowBoost = 1; },
    triggerEgg,
    flyToPlace,
    flyHome,
    setMood,
    setLanterns,
    lanternAscend
  };
}
