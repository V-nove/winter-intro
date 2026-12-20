// WINTERLAND — procedural 3D snow island (Three.js)
import * as THREE from './vendor/three.module.min.js';

export function initWorld({ canvas, worldEl, pins, onReady }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 260);
  const target = new THREE.Vector3(-1.6, 1.15, 0.2);

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0x86b7dc, 0x091722, 0.8);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x24425c, 0.32);
  scene.add(ambient);
  const moonLight = new THREE.DirectionalLight(0xd7e9ff, 2.35);
  moonLight.position.set(-16, 26, 14);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.left = -22;
  moonLight.shadow.camera.right = 22;
  moonLight.shadow.camera.top = 20;
  moonLight.shadow.camera.bottom = -20;
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 80;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.03;
  scene.add(moonLight);
  [
    [-7.4, 2.6, 4.6, 0xffb96d, 34, 11],
    [7.3, 2.7, 2.2, 0xffb066, 38, 12],
    [-16.6, 2.2, 1.3, 0xffc680, 26, 9],
    [4.2, 2.0, -3.4, 0xffc98a, 22, 9],
    [-0.7, 2.0, 2.9, 0xffb877, 20, 8]
  ].forEach(([x, y, z, c, i, d]) => {
    const l = new THREE.PointLight(c, i, d, 2);
    l.position.set(x, y, z);
    scene.add(l);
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
  const emitWarm = new THREE.MeshBasicMaterial({ color: 0xffd480, toneMapped: false });
  const emitSoft = new THREE.MeshBasicMaterial({ color: 0xffe6ba, toneMapped: false });
  const snowMat = M(0xeef6fb, 0.62);
  const frameMat = M(0xf4efe4, 0.8);
  const darkMat = M(0x1b2b35, 0.8);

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
  const snowA = new THREE.Color('#b9d2e2');
  const snowB = new THREE.Color('#e8f2f8');
  const sandC = new THREE.Color('#b9aa94');
  const rockC = new THREE.Color('#3f5363');
  const tmpC = new THREE.Color();
  function buildTerrain(maskFn, heightFn, bounds, segX, segZ) {
    const nx = segX + 1, nz = segZ + 1;
    const pos = new Float32Array(nx * nz * 3);
    const col = new Float32Array(nx * nz * 3);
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
        if (m <= 0.01) tmpC.copy(rockC).multiplyScalar(0.8);
        else if (m < 0.055) tmpC.copy(rockC);
        else if (m < 0.135) tmpC.copy(rockC).lerp(sandC, (m - 0.055) / 0.08);
        else if (m < 0.25) tmpC.copy(sandC).lerp(snowA, (m - 0.135) / 0.115);
        else {
          const n = Math.min(1, Math.max(0, 0.5 + 0.5 * Math.sin(x * 0.9 + 0.5) * Math.cos(z * 1.1 + 0.4)));
          tmpC.copy(snowA).lerp(snowB, 0.35 + 0.55 * n);
        }
        col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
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
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }
  scene.add(buildTerrain(mainMask, mainHeight, { minX: -11.5, maxX: 17, minZ: -10.2, maxZ: 9.6 }, 150, 110));
  scene.add(buildTerrain(isletMask, isletHeight, { minX: -20.2, maxX: -12.2, minZ: -2.2, maxZ: 4.6 }, 52, 44));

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
  function makeHouse({ x, z, rot = 0, w = 1.6, h = 0.95, d = 1.25, body = 0xd9e3ea, roof = 0x3f7d77, roofH = 0.7, glow = 1.7, windows = 1, door = 0x24323c }) {
    const g = new THREE.Group();
    g.position.set(x, terrainY(x, z) - 0.04, z); g.rotation.y = rot;
    addBox(g, w * 1.18, 0.26, d * 1.18, M(0x30434f, 0.95), 0, 0.04, 0);
    const base = 0.16;
    addBox(g, w, h, d, M(body, 0.86), 0, base + h / 2, 0);
    const rg = gableMesh(w * 1.14, d * 1.14, roofH, M(roof, 0.78)); rg.position.y = base + h; g.add(rg);
    const sg = gableMesh(w * 1.05, d * 1.06, roofH * 0.9, snowMat); sg.position.y = base + h + 0.04; g.add(sg);
    addBox(g, w * 0.22, h * 0.44, 0.05, M(door, 0.8), -w * 0.24, base + h * 0.24, d / 2 + 0.03, false);
    for (let i = 0; i < windows; i++) {
      const wx = windows === 1 ? w * 0.2 : (i === 0 ? -w * 0.08 : w * 0.26);
      const wy = base + h * 0.56;
      const wz = d / 2 + 0.035;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.24, h * 0.3), frameMat); frame.position.set(wx, wy, wz); g.add(frame);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.19, h * 0.24), emitWarm); glass.position.set(wx, wy, wz + 0.008); g.add(glass);
      addGlow(g, wx, wy, wz + 0.35, glow * 1.5, 0xffc27a, 0.58);
    }
    addGlow(g, 0, base + h * 0.5, d / 2 + 0.5, glow * 2.1, 0xffb96d, 0.3);
    scene.add(g);
    return g;
  }

  /* 0 — harbor cottage */
  makeHouse({ x: -16.95, z: 0.55, rot: 0.12, w: 1.35, h: 0.88, d: 1.1, body: 0xdde7ee, roof: 0xc67c86, roofH: 0.66, glow: 1.5 });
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
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = 0.15; scene.add(g);
    addCyl(g, 1.9, 2.0, 0.26, 32, M(0x8b6a52, 0.85), 0, 0.14, 0);
    addCyl(g, 1.55, 1.55, 0.05, 32, M(0x4f3d30, 0.7, 0, 0x22160b, 0.4), 0, 0.3, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      addCyl(g, 0.055, 0.075, 1.75, 8, M(0xf0e5cf, 0.75), Math.cos(a) * 1.58, 1.14, Math.sin(a) * 1.58);
    }
    const canopyGeo = new THREE.SphereGeometry(1.96, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf3dfb9, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide, emissive: 0x4a3418, emissiveIntensity: 0.3 });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat); canopy.scale.y = 0.56; canopy.position.y = 2.02; canopy.castShadow = true; g.add(canopy);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.93, 0.06, 8, 40), M(0xc67c86, 0.7)); rim.rotation.x = Math.PI / 2; rim.position.y = 2.03; g.add(rim);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), emitSoft);
      b.position.set(Math.cos(a) * 1.93, 1.98, Math.sin(a) * 1.93); g.add(b);
    }
    addGlow(g, 0, 1.15, 0, 5.2, 0xffbf7a, 0.42);
    // a few tiny audience stones / seats in front
    for (let i = -2; i <= 2; i++) {
      addCyl(g, 0.14, 0.16, 0.18, 8, M(0x6a7f8c, 0.9), i * 0.62, 0.04, 2.35 + Math.abs(i) * 0.08, false);
    }
  })();

  /* 2 — record shop */
  (() => {
    const g = makeHouse({ x: -3.6, z: 0.3, rot: 0.1, w: 1.6, h: 0.92, d: 1.25, body: 0xdce6ed, roof: 0x3f7d77, roofH: 0.66, glow: 1.9, windows: 1 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 24), M(0x131e25, 0.5, 0.2));
    disc.rotation.x = Math.PI / 2; disc.position.set(0.42, 1.02, 0.67); g.add(disc);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16), M(0xf4e3c2, 0.7));
    label.rotation.x = Math.PI / 2; label.position.set(0.42, 1.02, 0.685); g.add(label);
    addGlow(g, 0.42, 1.02, 0.9, 1.5, 0xffd9a0, 0.5);
  })();

  /* 3 — photo gallery */
  (() => {
    const g = makeHouse({ x: 4.2, z: -4.2, rot: -0.08, w: 1.85, h: 0.95, d: 1.3, body: 0xe8eff3, roof: 0xc67c86, roofH: 0.72, glow: 2.0, windows: 1 });
    [-0.52, 0, 0.52].forEach((wx, i) => {
      addBox(g, 0.34, 0.42, 0.04, frameMat, wx, 1.32, 0.67, false);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.32), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffd480 : 0xa7cfe3, toneMapped: false }));
      glass.position.set(wx, 1.32, 0.7); g.add(glass);
    });
    const lean = new THREE.Group(); lean.position.set(1.45, 0.15, 0.85); lean.rotation.set(-0.15, 0.35, 0.08); g.add(lean);
    addBox(lean, 0.55, 0.72, 0.05, frameMat, 0, 0.36, 0, true);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.54), new THREE.MeshBasicMaterial({ color: 0x9fc9dc, toneMapped: false })); pic.position.set(0, 0.36, 0.032); lean.add(pic);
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
    const sm = new THREE.Group(); sm.position.set(sx, sy, sz); scene.add(sm);
    const ball = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), M(0xf4f8fb, 0.72)); m.position.y = y; m.castShadow = true; sm.add(m); };
    ball(0.28, 0.26); ball(0.2, 0.62); ball(0.14, 0.9);
    addCyl(sm, 0, 0.045, 0.16, 6, M(0xe08a56, 0.8), 0, 0.9, 0.2).rotation.x = Math.PI / 2;
    addCyl(sm, 0.17, 0.19, 0.06, 10, M(0x22333e, 0.8), 0, 1.02, 0);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17242c });
    [-0.05, 0.05].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat); e.position.set(ex, 0.94, 0.13); sm.add(e); });
  })();

  /* 5 — winter cabin */
  (() => {
    const g = makeHouse({ x: 7.3, z: 1.6, rot: -0.06, w: 2.0, h: 1.05, d: 1.5, body: 0x7c5c45, roof: 0x4f3a2d, roofH: 0.8, glow: 2.4, windows: 2 });
    addBox(g, 0.26, 0.9, 0.26, M(0x4a3b34, 0.9), -0.52, 2.05, -0.18);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xdfe9f0, transparent: true, opacity: 0.28, depthWrite: false });
    [[0, 2.7, 0, 0.2], [0.12, 3.05, 0.05, 0.28], [0.28, 3.45, 0.1, 0.35]].forEach(([dx, y, dz, r]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), smokeMat); s.position.set(-0.52 + dx, y, -0.18 + dz); g.add(s);
    });
  })();

  /* 6 — observatory + lighthouse */
  (() => {
    const x = 11.1, z = -3.2, y = terrainY(x, z);
    const g = new THREE.Group(); g.position.set(x, y - 0.05, z); scene.add(g);
    addCyl(g, 0.96, 1.06, 1.06, 20, M(0xe6edf2, 0.82), 0, 0.53, 0);
    addCyl(g, 1.02, 1.02, 0.12, 20, M(0x4b6372, 0.8), 0, 1.1, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(0x9fc7da, 0.38, 0.22));
    dome.position.y = 1.14; dome.castShadow = true; g.add(dome);
    addBox(g, 0.18, 0.62, 0.05, darkMat, 0, 1.55, 0.86, false);
    const scope = addCyl(g, 0.09, 0.11, 1.25, 10, M(0x3b4a55, 0.5, 0.35), 0.3, 2.0, 0.28);
    scope.rotation.z = -0.72; scope.rotation.x = 0.25;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.42), emitWarm); win.position.set(0, 0.6, 1.02); g.add(win);
    addGlow(g, 0, 0.62, 1.4, 2.0, 0xffc680, 0.55);
    // lighthouse
    const lx = 12.9, lz = -0.4, ly = terrainY(lx, lz);
    const l = new THREE.Group(); l.position.set(lx, ly - 0.05, lz); scene.add(l);
    addCyl(l, 0.4, 0.52, 2.5, 16, M(0xeef3f7, 0.7), 0, 1.25, 0);
    addCyl(l, 0.445, 0.47, 0.42, 16, M(0xc67c86, 0.8), 0, 1.2, 0);
    addCyl(l, 0.5, 0.5, 0.12, 16, M(0x394b57, 0.8), 0, 2.56, 0);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.42, 12), emitSoft); lamp.position.y = 2.82; l.add(lamp);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.5, 16), M(0xc67c86, 0.8)); roof.position.y = 3.26; roof.castShadow = true; l.add(roof);
    addGlow(l, 0, 2.82, 0, 2.6, 0xffdba2, 0.7);
  })();

  /* 7 — notebook shop */
  (() => {
    const g = makeHouse({ x: -0.7, z: 2.1, rot: 0.06, w: 1.4, h: 0.92, d: 1.15, body: 0x2f5166, roof: 0x7d5a78, roofH: 0.64, glow: 1.8, windows: 1 });
    addBox(g, 0.42, 0.3, 0.05, frameMat, 0.4, 1.32, 0.62, false);
    [-0.07, 0, 0.07].forEach((dy) => addBox(g, 0.28, 0.025, 0.02, M(0x55626c, 0.8), 0.4, 1.32 + dy, 0.65, false));
    addGlow(g, 0.4, 1.32, 0.85, 1.2, 0xffd9a0, 0.45);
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

  /* ---------- a few small unmarked huts ---------- */
  (() => {
    const spots = [[-5.8, -1.6, 0.3, 0xd9e3ea, 0x3f7d77], [2.4, -1.0, -0.2, 0x7c5c45, 0x4f3a2d], [9.0, 3.8, -0.3, 0xdde7ee, 0xc67c86]];
    spots.forEach(([x, z, rot, body, roof]) => {
      const g = new THREE.Group(); g.position.set(x, terrainY(x, z) - 0.02, z); g.rotation.y = rot; scene.add(g);
      addBox(g, 0.8, 0.16, 0.8, M(0x30434f, 0.95), 0, 0.03, 0);
      addBox(g, 0.62, 0.5, 0.55, M(body, 0.86), 0, 0.42, 0);
      const r = gableMesh(0.76, 0.68, 0.4, M(roof, 0.8)); r.position.y = 0.67; g.add(r);
      const s = gableMesh(0.7, 0.72, 0.36, snowMat); s.position.y = 0.7; g.add(s);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), emitWarm); win.position.set(0.12, 0.42, 0.286); g.add(win);
      addGlow(g, 0.12, 0.42, 0.5, 1.0, 0xffc27a, 0.6);
    });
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

  /* ---------- trees (instanced) ---------- */
  {
    const rng = (() => { let s = 20270101; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const trees = [];
    let guard = 0;
    while (trees.length < 84 && guard++ < 5000) {
      const x = -10.5 + rng() * 26, z = -9.2 + rng() * 18;
      const m = mainMask(x, z);
      if (m < 0.2) continue;
      if (nearSite(x, z, 2.05)) continue;
      if (x > 9.8 && z < -1.5) continue;
      trees.push({ x, z, s: 0.62 + rng() * 0.55, r: rng() * Math.PI * 2 });
    }
    guard = 0; let isletTrees = 0;
    while (isletTrees < 6 && guard++ < 600) {
      const x = -19.2 + rng() * 6.0, z = -1.6 + rng() * 5.2;
      if (isletMask(x, z) < 0.22) continue;
      if ((x + 16.95) ** 2 + (z - 0.55) ** 2 < 2.2 * 2.2) continue;
      trees.push({ x, z, s: 0.55 + rng() * 0.45, r: rng() * Math.PI * 2 }); isletTrees++;
    }
    const count = trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.055, 0.085, 0.5, 5).translate(0, 0.25, 0);
    const coneAGeo = new THREE.ConeGeometry(0.46, 0.82, 7).translate(0, 0.78, 0);
    const coneBGeo = new THREE.ConeGeometry(0.33, 0.64, 7).translate(0, 1.22, 0);
    const capGeo = new THREE.ConeGeometry(0.24, 0.44, 7).translate(0, 1.36, 0);
    const trunkIM = new THREE.InstancedMesh(trunkGeo, M(0x4b382b, 0.92), count);
    const aIM = new THREE.InstancedMesh(coneAGeo, M(0x1f4b47, 0.92), count);
    const bIM = new THREE.InstancedMesh(coneBGeo, M(0x2a5d57, 0.9), count);
    const cIM = new THREE.InstancedMesh(capGeo, M(0xe9f3f9, 0.65), count);
    const dummy = new THREE.Object3D();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, terrainY(t.x, t.z) - 0.05, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.setScalar(t.s); dummy.updateMatrix();
      trunkIM.setMatrixAt(i, dummy.matrix); aIM.setMatrixAt(i, dummy.matrix); bIM.setMatrixAt(i, dummy.matrix); cIM.setMatrixAt(i, dummy.matrix);
    });
    [trunkIM, aIM, bIM, cIM].forEach((im) => { im.castShadow = true; im.receiveShadow = true; scene.add(im); });
  }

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
      rock.position.set(x, 0.02 + rng() * 0.1, z); rock.scale.y = 0.7 + rng() * 0.3; rock.rotation.set(rng(), rng() * 6, rng());
      rock.castShadow = true; rock.receiveShadow = true; scene.add(rock);
    }
    const floeMat = new THREE.MeshStandardMaterial({ color: 0xd8ecf6, roughness: 0.55, transparent: true, opacity: 0.82 });
    [[-20.8, -1.4, 0.7], [-21.4, 4.6, 0.5], [14.8, 5.6, 0.6], [-6.4, 8.6, 0.55], [4.6, 9.6, 0.45], [17.2, 2.4, 0.5]].forEach(([x, z, r], i) => {
      const floe = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.09, 7), floeMat);
      floe.position.set(x, 0.05, z); floe.rotation.y = i * 0.9; scene.add(floe);
    });
  }

  /* ---------- snow particles ---------- */
  const snowCount = 520;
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

  /* ---------- camera & controls ---------- */
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  let baseAz = 0.32, basePhi = 0.85, baseDist = 47;
  let azOff = 0, phiOff = 0, zoom = 1;
  let dragging = false, lastX = 0, lastY = 0, activePointer = null;

  function fitCamera() {
    const w = worldEl.clientWidth || window.innerWidth, h = worldEl.clientHeight || window.innerHeight;
    const aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const portrait = aspect < 0.82;
    baseAz = portrait ? 1.48 : 0.32;
    basePhi = portrait ? 0.95 : 0.85;
    if (portrait) target.set(-1.3, 1.1, 0.0);
    else target.set(-3.8, 1.0, -1.5);
    const needW = portrait ? 23.5 : 46;
    baseDist = Math.max(portrait ? 60 : 42, needW / (2 * Math.tan(fovRad / 2) * aspect));
    worldEl.classList.toggle('is-portrait', portrait);
  }

  function updateCamera() {
    const az = baseAz + azOff;
    const phi = THREE.MathUtils.clamp(basePhi + phiOff, 0.5, 1.2);
    const dist = baseDist * zoom;
    camera.position.set(
      target.x + dist * Math.sin(phi) * Math.sin(az),
      target.y + dist * Math.cos(phi),
      target.z + dist * Math.sin(phi) * Math.cos(az)
    );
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
    dragging = true; activePointer = e.pointerId; lastX = e.clientX; lastY = e.clientY;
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
  const endDrag = (e) => { if (e.pointerId === activePointer) { dragging = false; activePointer = null; } };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = THREE.MathUtils.clamp(zoom * (1 + e.deltaY * 0.0009), 0.68, 1.45);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { azOff = 0; phiOff = 0; zoom = 1; });

  window.addEventListener('resize', () => { fitCamera(); updateCamera(); });
  fitCamera();

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }, { threshold: 0 }).observe(worldEl);
  }
  let firstFrame = true;
  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || !visible || document.body.classList.contains('is-locked')) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    waterUniforms.uTime.value = t;
    // snow
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      arr[i * 3 + 1] -= snowVel[i] * dt * 1.1;
      arr[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.12;
      if (arr[i * 3 + 1] < 0) { arr[i * 3 + 1] = 14; arr[i * 3] = -24 + Math.random() * 48; arr[i * 3 + 2] = -14 + Math.random() * 28; }
    }
    snowGeo.attributes.position.needsUpdate = true;
    boat.position.y = 0.02 + Math.sin(t * 0.9) * 0.045;
    boat.rotation.z = Math.sin(t * 0.7) * 0.03;
    updateCamera();
    if (firstFrame) { renderer.shadowMap.needsUpdate = true; firstFrame = false; }
    renderer.render(scene, camera);
    updatePins();
  }

  // initial render then reveal
  updateCamera();
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  updatePins();
  if (typeof onReady === 'function') onReady();
  animate();

  const MOOD_PALETTES = {
    snow: { moon: 0xd7e9ff, sky: 0x86b7dc, ground: 0x091722, ambient: 0x24425c, tint: [1, 1, 1], exposure: 1.0 },
    spark: { moon: 0xffcf9e, sky: 0xd9a077, ground: 0x2b1212, ambient: 0x4a2a22, tint: [1.22, 0.9, 0.62], exposure: 1.06 },
    blue: { moon: 0xb8dcff, sky: 0x86b3e6, ground: 0x07131f, ambient: 0x1e3a5a, tint: [0.78, 0.95, 1.25], exposure: 1.02 },
    saddle: { moon: 0xffc5da, sky: 0xc794b8, ground: 0x1c0d1c, ambient: 0x40223c, tint: [1.15, 0.82, 1.05], exposure: 1.04 }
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

  return {
    zoomBy(f) { zoom = THREE.MathUtils.clamp(zoom * f, 0.68, 1.45); },
    reset() { azOff = 0; phiOff = 0; zoom = 1; },
    setMood
  };
}
