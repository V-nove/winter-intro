import * as THREE from './vendor/three.module.min.js';

function makeCanvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSnowGlobe(canvas) {
  const W = 900, H = 900;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04101b);
  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 60);
  camera.position.set(0, 0.28, 7.15);
  camera.lookAt(0, -0.22, 0);

  // dark, softly lit backdrop with a cool halo behind the globe
  const backdropTex = makeCanvasTex(1024, 1024, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.52, h * 0.42, 20, w * 0.52, h * 0.48, w * 0.66);
    g.addColorStop(0, '#1b4c6d'); g.addColorStop(0.32, '#0e2c45'); g.addColorStop(0.7, '#071726'); g.addColorStop(1, '#030b13');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    let s = 9917; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 140; i++) {
      const x = rng() * w, y = rng() * h * 0.8, a = 0.08 + rng() * 0.32;
      ctx.fillStyle = `rgba(222,242,255,${a})`; ctx.beginPath(); ctx.arc(x, y, 0.5 + rng() * 1.6, 0, 6.283); ctx.fill();
    }
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: backdropTex, depthWrite: false }));
  backdrop.position.set(0, 0, -5); scene.add(backdrop);

  // studio environment for glass and metals
  const envTex = makeCanvasTex(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#bcd8ee'); g.addColorStop(0.3, '#3d6d92'); g.addColorStop(0.52, '#0f2a42'); g.addColorStop(0.72, '#4b6074'); g.addColorStop(1, '#1a1416');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w * 0.24, h * 0.25, 4, w * 0.24, h * 0.25, 170);
    rg.addColorStop(0, 'rgba(255,255,255,.96)'); rg.addColorStop(0.2, 'rgba(234,246,255,.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    const wg = ctx.createRadialGradient(w * 0.76, h * 0.42, 3, w * 0.76, h * 0.42, 140);
    wg.addColorStop(0, 'rgba(255,201,124,.8)'); wg.addColorStop(1, 'rgba(255,201,124,0)');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, w, h);
  });
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;
  envTex.dispose(); pmrem.dispose();

  // lights
  scene.add(new THREE.HemisphereLight(0xc7e1fa, 0x102030, 0.72));
  const key = new THREE.DirectionalLight(0xd8ecff, 1.9); key.position.set(-3.2, 5, 4.5); scene.add(key);
  const fill = new THREE.DirectionalLight(0x6f9ec8, 0.55); fill.position.set(2.4, 1.4, -3.5); scene.add(fill);
  const warm1 = new THREE.PointLight(0xffbf7d, 6.5, 6.5, 2); warm1.position.set(0.35, 0.1, 0.7); scene.add(warm1);
  const warm2 = new THREE.PointLight(0xffd7a4, 3.2, 5.5, 2); warm2.position.set(-0.55, -0.1, 0.65); scene.add(warm2);

  const glowTex = makeCanvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,244,220,.8)'); g.addColorStop(0.6, 'rgba(255,220,160,.22)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(64, 64, 64, 0, 6.283); ctx.fill();
  });

  // soft grounded shadow beneath the pedestal (no hard desk edge)
  const shadowTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(0.45, 'rgba(0,0,0,.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const softShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  softShadow.rotation.x = -Math.PI / 2; softShadow.position.set(0, -1.99, 0.25); scene.add(softShadow);

  // globe center is at y = 0.2; glass radius 1.45
  const CY = 0.2, R = 1.45;
  const glassGroup = new THREE.Group(); scene.add(glassGroup);
  const baseGroup = new THREE.Group(); scene.add(baseGroup);

  // ---------- pedestal ----------
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x24191c, roughness: 0.34, metalness: 0.14 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd7b47c, roughness: 0.24, metalness: 0.88 });
  const lathePts = [
    new THREE.Vector2(0.0, -1.98), new THREE.Vector2(0.92, -1.98), new THREE.Vector2(1.10, -1.90),
    new THREE.Vector2(1.12, -1.82), new THREE.Vector2(0.94, -1.72), new THREE.Vector2(0.86, -1.62),
    new THREE.Vector2(0.86, -1.47), new THREE.Vector2(0.98, -1.38), new THREE.Vector2(0.98, -1.28),
    new THREE.Vector2(0.80, -1.22)
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 72), woodMat); baseGroup.add(base);
  [[-1.87, 1.115, 0.024], [-1.74, 0.955, 0.02], [-1.31, 0.985, 0.022], [-1.39, 0.99, 0.018]].forEach(([y, r, t]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 72), goldMat); ring.rotation.x = Math.PI / 2; ring.position.y = y; baseGroup.add(ring);
  });
  const topSnow = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 72), new THREE.MeshStandardMaterial({ color: 0xf1f9ff, roughness: 0.8 }));
  topSnow.rotation.x = Math.PI / 2; topSnow.position.y = -1.27; baseGroup.add(topSnow);
  // plaque
  const plaqueCanvas = document.createElement('canvas'); plaqueCanvas.width = 512; plaqueCanvas.height = 132;
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas); plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.24), new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true }));
  plaque.position.set(0, -1.6, 0.965); plaque.rotation.x = -0.06; baseGroup.add(plaque);
  function drawPlaque(name) {
    const c = plaqueCanvas.getContext('2d'); c.clearRect(0, 0, 512, 132);
    const g = c.createLinearGradient(0, 0, 512, 132); g.addColorStop(0, '#1a120f'); g.addColorStop(0.5, '#2c1d15'); g.addColorStop(1, '#100b0a');
    c.fillStyle = g; c.beginPath(); c.roundRect(3, 3, 506, 126, 15); c.fill();
    c.strokeStyle = 'rgba(236, 205, 154, .8)'; c.lineWidth = 4; c.stroke();
    c.textAlign = 'center'; c.fillStyle = '#f5d9a7'; c.font = '600 38px Georgia, "Times New Roman", serif'; c.fillText('WINTERLAND · 0101', 256, 56);
    c.fillStyle = 'rgba(247, 230, 205, .86)'; c.font = '500 24px "Songti SC", "SimSun", serif'; c.fillText((name || '雪国旅人') + ' 的雪景球', 256, 98);
    plaqueTex.needsUpdate = true;
  }

  // ---------- inner winter world ----------
  const world = new THREE.Group(); glassGroup.add(world);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xd9e9f5, roughness: 0.8, metalness: 0.0 });
  const snowBlue = new THREE.MeshStandardMaterial({ color: 0xa7c5dd, roughness: 0.85 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2a26, roughness: 0.9 });
  const greens = [0x0f2e27, 0x163b32, 0x1c463b, 0x235448].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.86 }));
  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffd999 });
  const coolMat = new THREE.MeshBasicMaterial({ color: 0xd9f0ff });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb8373e, roughness: 0.7 });
  const brownMat = new THREE.MeshStandardMaterial({ color: 0x5b3a2f, roughness: 0.82 });

  function addGlowSprite(parent, x, y, z, size, color = 0xffcf8f, opacity = 0.8) {
    const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s;
  }
  function addFir(x, z, s, central = false) {
    const g = new THREE.Group(); g.position.set(x, -0.44, z); g.scale.setScalar(s);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.3, 8), trunkMat); trunk.position.y = 0.15; g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const r = 0.43 - i * 0.085, h = 0.42 - i * 0.035, y = 0.34 + i * 0.25;
      const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), greens[i]); tier.position.y = y; tier.castShadow = false; g.add(tier);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.25, 14), snowMat); cap.position.set(0, y + h * 0.17, 0); g.add(cap);
    }
    if (central) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), warmMat); star.position.y = 1.37; g.add(star);
      addGlowSprite(g, 0, 1.37, 0.05, 0.34, 0xffdca2, 0.5);
      for (let i = 0; i < 14; i++) {
        const y = 0.3 + i * 0.068, rad = 0.32 * (1 - i / 16), a = i * 2.42;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), i % 3 === 0 ? coolMat : warmMat);
        b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(b);
      }
    }
    world.add(g); return g;
  }
  // snow ground (fills the bottom of the globe) + drifts
  const ground = new THREE.Mesh(new THREE.SphereGeometry(1.04, 48, 26), snowMat);
  ground.scale.set(1.02, 0.45, 0.91); ground.position.set(0, -0.86, 0); world.add(ground);
  const ground2 = new THREE.Mesh(new THREE.SphereGeometry(1.0, 40, 20), snowBlue);
  ground2.scale.set(0.9, 0.25, 0.8); ground2.position.set(0.05, -0.61, 0.05); world.add(ground2);
  // snow path
  const pathPts = [[-0.78, -0.47, 0.2], [-0.38, -0.41, 0.35], [0.05, -0.38, 0.25], [0.42, -0.42, 0.33], [0.75, -0.47, 0.12]];
  pathPts.forEach(([x, y, z], i) => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.33, 12), new THREE.MeshStandardMaterial({ color: 0x8aa9bd, roughness: 0.7 }));
    seg.rotation.z = Math.PI / 2; seg.rotation.y = i % 2 ? 0.28 : -0.22; seg.position.set(x, y, z); world.add(seg);
  });
  addFir(-0.55, -0.2, 0.74, false);
  addFir(-0.7, 0.12, 0.56, false);
  addFir(0.56, -0.22, 0.68, false);
  addFir(0.72, 0.08, 0.52, false);
  addFir(-0.32, 0.38, 0.44, false);
  addFir(0.46, 0.32, 0.40, false);
  addFir(0.0, 0.02, 1.0, true);
  // cabin
  (() => {
    const g = new THREE.Group(); g.position.set(-0.48, -0.43, 0.36); g.rotation.y = 0.28; g.scale.setScalar(0.86); world.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.32), brownMat); body.position.y = 0.125; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 4), snowMat); roof.position.y = 0.35; roof.rotation.y = Math.PI / 4; g.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), warmMat); win.position.set(-0.06, 0.14, 0.166); g.add(win);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.15), new THREE.MeshStandardMaterial({ color: 0x3a2620, roughness: 0.9 })); door.position.set(0.1, 0.08, 0.166); g.add(door);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.055), trunkMat); chim.position.set(0.13, 0.41, -0.06); g.add(chim);
    addGlowSprite(g, -0.06, 0.14, 0.22, 0.28, 0xffc77b, 0.42);
  })();
  // snowman
  (() => {
    const g = new THREE.Group(); g.position.set(0.34, -0.43, 0.5); world.add(g);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), snowMat); b1.position.y = 0.1; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.074, 16, 12), snowMat); b2.position.y = 0.235; g.add(b2);
    const eye = new THREE.MeshBasicMaterial({ color: 0x14202b });
    [-0.024, 0.024].forEach((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eye); e.position.set(x, 0.255, 0.064); g.add(e); });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 8), warmMat); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.235, 0.09); g.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 18), redMat); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.185; g.add(scarf);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 12), redMat); hat.position.y = 0.33; g.add(hat);
  })();
  // gifts
  [[0.12, -0.42, 0.45, 0.09, 0xb8373e], [-0.16, -0.41, 0.5, 0.07, 0x2f6659], [0.48, -0.41, -0.04, 0.075, 0x8b5a8f], [-0.24, -0.42, -0.1, 0.065, 0xc79250]].forEach(([x, y, z, s, c]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.76, s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })); b.position.set(x, y + s * 0.38, z); b.rotation.y = x * 3; world.add(b);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 0.8, s * 1.03), goldMat); rb.position.copy(b.position); rb.rotation.copy(b.rotation); world.add(rb);
  });
  // tiny path lamps
  [[-0.32, -0.4, 0.42], [0.19, -0.38, 0.31], [0.55, -0.42, 0.2]].forEach(([x, y, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.22, 6), trunkMat); pole.position.set(x, y + 0.11, z); world.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), warmMat); lamp.position.set(x, y + 0.25, z); world.add(lamp);
    addGlowSprite(world, x, y + 0.25, z + 0.03, 0.2, 0xffcd86, 0.42);
  });

  // inner glow sprites for central tree etc.
  addGlowSprite(world, 0, -0.08, 0.12, 0.55, 0xffbf7a, 0.11);
  addGlowSprite(world, -0.32, -0.22, 0.25, 0.5, 0xb9deff, 0.08);

  // ---------- glass sphere + fresnel / specular shell ----------
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfeeff, roughness: 0.02, metalness: 0.0, transmission: 0.9, thickness: 0.34, ior: 1.46,
    clearcoat: 1.0, clearcoatRoughness: 0.025, transparent: true, opacity: 0.24, envMapIntensity: 1.0,
    depthWrite: false, side: THREE.FrontSide
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 80, 56), glassMat);
  glass.position.y = CY; glass.renderOrder = 20; glassGroup.add(glass);
  const rimMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(vN); vec3 v = normalize(vV); float f = pow(1.0 - max(dot(n, v), 0.0), 3.1); vec3 l = normalize(vec3(-0.5, 0.72, 0.55)); float sp = pow(max(dot(n, normalize(l + v)), 0.0), 110.0); vec3 col = vec3(0.58, 0.8, 1.0) * f * 0.85 + vec3(1.0, 0.99, 0.96) * sp * 1.35; gl_FragColor = vec4(col, clamp(f * 0.95 + sp, 0.0, 1.0)); }`
  });
  const rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 80, 56), rimMat);
  rim.position.y = CY; rim.renderOrder = 21; glassGroup.add(rim);

  // ---------- snow particles inside the globe ----------
  const SNOW_N = 560;
  const snowPos = new Float32Array(SNOW_N * 3);
  const snowData = [];
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMatPts = new THREE.PointsMaterial({ map: glowTex, color: 0xf2fbff, size: 0.045, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
  const snowPoints = new THREE.Points(snowGeo, snowMatPts); snowPoints.frustumCulled = false; snowPoints.renderOrder = 19; glassGroup.add(snowPoints);
  let sseed = 7777; const srng = () => { sseed = (sseed * 1664525 + 1013904223) >>> 0; return sseed / 4294967296; };
  for (let i = 0; i < SNOW_N; i++) {
    let x, y, z, d;
    do { x = (srng() - 0.5) * 2.5; y = -0.35 + srng() * 1.65; z = (srng() - 0.5) * 2.5; d = Math.hypot(x, y - CY, z); } while (d > 1.34 || y < -0.25);
    snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; snowPos[i * 3 + 2] = z;
    snowData.push({ vx: 0, vy: -0.025 - srng() * 0.06, vz: 0, seed: srng() * 6.28, speed: 0.02 + srng() * 0.055 });
  }

  // ---------- animation / shake ----------
  let running = false, raf = 0, last = 0, time = 0, shakeStart = -9999, shakeDir = 1;
  function updateParticles(dt, now) {
    const age = (now - shakeStart) / 1000;
    const shaking = age >= 0 && age < 1.25;
    const k = shaking ? Math.max(0, 1 - age / 1.25) : 0;
    for (let i = 0; i < SNOW_N; i++) {
      const p = snowData[i]; let x = snowPos[i * 3], y = snowPos[i * 3 + 1], z = snowPos[i * 3 + 2];
      if (shaking) {
        p.vx += (-z * shakeDir * 1.25 + (Math.random() - 0.5) * 0.9) * dt * k;
        p.vz += (x * shakeDir * 1.25 + (Math.random() - 0.5) * 0.9) * dt * k;
        p.vy += (0.35 + (Math.random() - 0.5) * 0.45) * dt * k;
        p.vx *= 0.985; p.vy *= 0.985; p.vz *= 0.985;
      } else {
        p.vx += (Math.sin(time * 0.5 + p.seed) * 0.06 - p.vx) * Math.min(1, dt * 2.2);
        p.vz += (Math.cos(time * 0.43 + p.seed * 1.3) * 0.05 - p.vz) * Math.min(1, dt * 2.2);
        p.vy += (-p.speed - p.vy) * Math.min(1, dt * 1.7);
      }
      x += p.vx * dt; y += p.vy * dt; z += p.vz * dt;
      // keep particles inside the glass and above the snow
      let d = Math.hypot(x, y - CY, z);
      if (d > 1.36) { const s = 1.36 / d; x *= s; z *= s; y = CY + (y - CY) * s; p.vx *= 0.8; p.vz *= 0.8; }
      if (y < -0.3) { y = -0.28; p.vy = Math.abs(p.vy) * 0.3 + 0.015; }
      if (!shaking && y < -0.16 && p.vy <= 0) {
        const rr = Math.sqrt(srng()) * 0.85, aa = srng() * 6.283; x = Math.cos(aa) * rr; z = Math.sin(aa) * rr; y = 1.22 + srng() * 0.12; p.vx = 0; p.vz = 0; p.vy = -p.speed;
      }
      snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; snowPos[i * 3 + 2] = z;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
  function animate(now) {
    if (!running) { raf = 0; return; }
    raf = requestAnimationFrame(animate);
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt;
    const age = (now - shakeStart) / 1000;
    const shaking = age >= 0 && age < 1.25;
    const amp = shaking ? Math.max(0, 1 - age / 1.25) : 0;
    // gentle shake, much smaller than the old canvas version
    glassGroup.position.x = Math.sin(time * 49) * amp * amp * 0.028 * shakeDir;
    glassGroup.rotation.z = Math.sin(time * 56) * amp * amp * 0.030 * shakeDir;
    glassGroup.rotation.x = Math.sin(time * 44 + 0.5) * amp * amp * 0.011;
    glassGroup.position.y = Math.sin(time * 51 + 0.7) * amp * amp * 0.010;
    updateParticles(dt, now);
    // subtle drift of the whole miniature
    world.rotation.y = Math.sin(time * 0.22) * 0.035;
    snowPoints.rotation.y = Math.sin(time * 0.13) * 0.04;
    renderer.render(scene, camera);
  }
  function setCaption(name) { drawPlaque(name); }
  function shake() {
    shakeStart = performance.now();
    shakeDir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < SNOW_N; i++) {
      const p = snowData[i];
      p.vx += shakeDir * (0.25 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.4;
      p.vz += (Math.random() - 0.5) * 0.45;
      p.vy += 0.2 + Math.random() * 0.4;
    }
  }
  function start() { if (running) return; running = true; last = 0; if (!raf) raf = requestAnimationFrame(animate); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  function snapshot() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); }
  function dispose() { stop(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } }); renderer.dispose(); }
  drawPlaque('雪国旅人'); start();
  return { start, stop, shake, setCaption, snapshot, dispose };
}
