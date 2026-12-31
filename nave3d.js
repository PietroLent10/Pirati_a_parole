import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const woods = {};
function planks(base, rows = 14) {
  return woods[base] || (woods[base] = drawPlanks(base, rows));
}
function drawPlanks(base, rows) {
  rows = Math.max(4, Math.round(rows / 2));
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 200;
      while (x < w) {
        const len = 160 + rnd() * 220, l = rnd() * 0.3 - 0.13;
        g.fillStyle = l > 0 ? `rgba(255,205,130,${l})` : `rgba(40,12,0,${-l * 1.6})`;
        g.fillRect(x, r * rh, len, rh);
        g.fillStyle = 'rgba(30,8,0,.75)'; g.fillRect(x, r * rh, 7, rh);
        g.fillStyle = '#2a1204';
        for (const nx of [x + 14, x + len - 14]) { g.beginPath(); g.arc(nx, r * rh + rh / 2, 3.5, 0, 7); g.fill(); }
        x += len;
      }
      for (let i = 0; i < 2; i++) { g.strokeStyle = 'rgba(50,20,0,.22)'; g.beginPath(); const x0 = rnd() * w, y0 = r * rh + rnd() * rh; g.moveTo(x0, y0); g.lineTo(x0 + 40 + rnd() * 90, y0 + rnd() * 4 - 2); g.stroke(); }
      g.fillStyle = 'rgba(25,6,0,.8)'; g.fillRect(0, r * rh, w, 9);
      g.fillStyle = 'rgba(255,220,160,.25)'; g.fillRect(0, r * rh + 4, w, 3);
    }
  });
}
const steps = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
steps.needsUpdate = true;
const mat = ({ roughness, metalness, ...o }) => new THREE.MeshToonMaterial({ gradientMap: steps, side: THREE.DoubleSide, ...o });

let ink = '#f6eedb';
function drawSkull(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round'; g.lineWidth = 17;
  for (const d of [1, -1]) {
    g.beginPath(); g.moveTo(-78 * d, 12); g.lineTo(78 * d, 100); g.stroke();
    for (const [px, py] of [[-78 * d, 12], [78 * d, 100]]) for (const [ox, oy] of [[-7 * d, 8], [7 * d, -9]]) { g.beginPath(); g.arc(px + ox, py + oy, 11, 0, 7); g.fill(); }
  }
  g.beginPath(); g.ellipse(0, -22, 62, 57, 0, 0, 7); g.fill();
  g.beginPath(); g.roundRect(-34, 14, 68, 42, 12); g.fill();
  g.fillStyle = ink === '#f6eedb' ? '#1b1210' : '#f6eedb';
  for (const d of [-1, 1]) { g.beginPath(); g.ellipse(25 * d, -15, 18, 20, d * 0.25, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(0, 6); g.lineTo(-10, 25); g.lineTo(10, 25); g.fill();
  g.lineWidth = 5; g.strokeStyle = g.fillStyle;
  for (const t of [-17, 0, 17]) { g.beginPath(); g.moveTo(t, 37); g.lineTo(t, 56); g.stroke(); }
  g.restore();
}
function sailTex(color, skull) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 7;
    for (let x = 64; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 8, h / 2, x, h); g.stroke(); }
    for (const [px, py, r] of [[70, 390, 17], [440, 330, 11], [400, 430, 20]]) {
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(px, py, r, r * 0.7, 0.7, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    if (skull) drawSkull(g, w / 2, h / 2 - 30, 1.75);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, h - 14 - ((x / 32) % 2) * (14 + rnd() * 20));
    g.lineTo(w, h); g.fill();
  });
}

export function buildShip(color) {
  seed = 7;
  ink = ['#f2f3f8', '#ffd21f', '#a6e22e', '#5fd8ff'].includes(color) ? '#222433' : '#f6eedb';
  const ship = new THREE.Group();
  const add = (geo, m, p, r) => { const o = new THREE.Mesh(geo, m); if (p) o.position.copy(p); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = true; ship.add(o); return o; };
  const wood = mat({ map: planks('#c9712c') });
  const dark = mat({ map: planks('#7a3a18', 6) });
  const deckM = mat({ map: planks('#eab56a', 12) });
  const trim = mat({ color: '#ffc93c', roughness: 0.45, metalness: 0.35 });
  const spar = mat({ color: '#9a5a28' });
  const iron = mat({ color: '#4a5266', roughness: 0.35, metalness: 0.7 });
  const rope = mat({ color: '#3a2a18' });
  const glow = mat({ color: '#ffd45c', emissive: '#ffb020', emissiveIntensity: 0.8 });

  // hull: lofted along x (stern -5, bow +5.4)
  const X0 = -5, X1 = 5.4, NX = 60, NV = 24;
  const half = (u) => 2.05 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.2 + 0.8 * u))), 0.62) + 0.02;
  const sheer = (u) => 1.55 + 1.15 * Math.pow(Math.max(0, 0.42 - u) / 0.42, 1.6) + 1.0 * Math.pow(Math.max(0, u - 0.66) / 0.34, 2);
  const keel = (u) => -1.45 + 2.3 * Math.pow(Math.max(0, u - 0.7) / 0.3, 2) + 0.7 * Math.pow(Math.max(0, 0.18 - u) / 0.18, 2);
  const pt = (u, v, side, out = 0) => {
    const y = keel(u) + (sheer(u) - keel(u)) * v;
    const belly = Math.pow(Math.sin(Math.min(1, v * 1.12) * Math.PI / 2), 0.55) * (1 - 0.13 * Math.pow(Math.max(0, v - 0.7) / 0.3, 2));
    return V(X0 + (X1 - X0) * u, y, side * (half(u) * belly + out));
  };
  const grid = (nu, nv, f, uvs = (u, v) => [u * 1.4, v]) => {
    const p = [], uv = [], idx = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; p.push(...f(u, v).toArray()); uv.push(...uvs(u, v)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  wood.map.wrapS = THREE.RepeatWrapping;
  for (const s of [1, -1]) add(grid(NX, NV, (u, v) => pt(u, v, s)), wood);
  add(grid(1, NV, (a, v) => pt(0, v, a ? 1 : -1)), dark);                       // stern
  add(grid(NX, 4, (u, w) => { const e = pt(u, 0.88, 1); return V(e.x, e.y, e.z * (w * 2 - 1) * 0.98); }, (u, v) => [u * 3, v]), deckM);
  const tube = (pts, r, m) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 10), m);
  const along = (v, s, out, a = 0, b = 1) => Array.from({ length: 40 }, (_, i) => pt(a + (b - a) * i / 39, v, s, out));
  for (const s of [1, -1]) {
    tube(along(1, s, 0.03), 0.14, trim);
    tube(along(0.8, s, 0.05), 0.1, dark);
    tube(along(0.5, s, 0.05), 0.11, dark);
    for (let u = 0.04; u < 0.98; u += 0.045) { const a = pt(u, 1, s); add(new THREE.CylinderGeometry(0.055, 0.07, 0.42, 8), spar, a.clone().add(V(0, 0.22, 0))); }
    tube(along(1, s, 0).map((p) => p.add(V(0, 0.45, 0))), 0.075, spar);
  }
  tube(Array.from({ length: 20 }, (_, i) => pt(0.62 + 0.38 * i / 19, 0, 1).setZ(0)), 0.17, dark);
  tube([pt(1, 0, 1).setZ(0), pt(1, 1, 1).setZ(0).add(V(0.1, 0.35, 0))], 0.17, trim);

  // cannons in gun ports
  for (const u of [0.3, 0.43, 0.56, 0.69]) for (const s of [1, -1]) {
    const c = pt(u, 0.65, s);
    add(new THREE.BoxGeometry(0.56, 0.52, 0.16), trim, c.clone().add(V(0, 0, s * 0.02)));
    add(new THREE.BoxGeometry(0.42, 0.38, 0.18), mat({ color: '#190b04' }), c.clone().add(V(0, 0, s * 0.04)));
    add(new THREE.CylinderGeometry(0.13, 0.16, 0.7, 20), iron, c.clone().add(V(0, -0.02, s * 0.35)), [Math.PI / 2, 0, 0]);
    add(new THREE.TorusGeometry(0.135, 0.045, 10, 20), iron, c.clone().add(V(0, -0.02, s * 0.7)));
    add(new THREE.BoxGeometry(0.6, 0.06, 0.34), spar, c.clone().add(V(0, 0.34, s * 0.14)), [s * 0.4, 0, 0]);
  }
  // stern cabin
  const top = sheer(0.08);
  add(new THREE.BoxGeometry(2.1, 1.0, 3.0), wood, V(-3.85, top + 0.3, 0));
  add(new THREE.BoxGeometry(2.45, 0.16, 3.35), dark, V(-3.85, top + 0.86, 0));
  for (const s of [1, -1]) for (const x of [-4.4, -3.75, -3.1]) {
    add(new THREE.BoxGeometry(0.4, 0.52, 0.06), trim, V(x, top + 0.32, s * 1.52));
    add(new THREE.BoxGeometry(0.28, 0.4, 0.08), glow, V(x, top + 0.32, s * 1.53));
  }
  for (let x = -4.95; x <= -2.7; x += 0.37) for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 8), spar, V(x, top + 1.12, s * 1.58));
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(2.5, 0.1, 0.12), trim, V(-3.85, top + 1.36, s * 1.58));
    add(new THREE.SphereGeometry(0.17, 16, 12), glow, V(-5.05, top + 1.7, s * 1.45));
    add(new THREE.ConeGeometry(0.24, 0.22, 8), iron, V(-5.05, top + 1.95, s * 1.45));
  }

  // masts, yards, sails
  const rod = (a, b, r, m, r2 = r) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r2, r, d.length(), 10), m, a.clone().add(b).multiplyScalar(0.5)); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };
  const plain = mat({ map: sailTex(color, false), transparent: true, alphaTest: 0.5, roughness: 0.95 });
  const emblem = mat({ map: sailTex(color, true), transparent: true, alphaTest: 0.5, roughness: 0.95 });
  const sail = (x, yTop, height, wTop, wBot, m) => {
    add(grid(24, 24, (u, v) => {
      const w = wBot + (wTop - wBot) * v, z = (u - 0.5) * w;
      const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.12 + 0.82 * v)) * 1.5;
      return V(x + belly - z * 0.28, yTop - height + height * v + (1 - v) * Math.sin(Math.PI * u) * 0.22, z);
    }, (u, v) => [1 - u, v]), m);
    rod(V(x + wTop * 0.15, yTop, -wTop / 2 - 0.25), V(x - wTop * 0.15, yTop, wTop / 2 + 0.25), 0.11, spar);
  };
  const mast = (x, h) => { rod(V(x, 0.8, 0), V(x, h, 0), 0.22, spar, 0.12); add(new THREE.SphereGeometry(0.17, 12, 10), trim, V(x, h + 0.1, 0)); };
  mast(0.4, 10.2); sail(0.55, 7.0, 3.7, 4.5, 5.1, emblem); sail(0.55, 9.3, 1.9, 3.0, 3.9, plain);
  mast(3.5, 7.4);  sail(3.65, 5.4, 2.2, 2.3, 2.8, plain);
  mast(-2.7, 8.3); sail(-2.55, 7.0, 2.5, 2.7, 3.2, plain);
  add(new THREE.CylinderGeometry(0.62, 0.45, 0.55, 14, 1, true), dark, V(0.4, 9.75, 0));
  add(new THREE.TorusGeometry(0.63, 0.06, 8, 20), trim, V(0.4, 10.02, 0), [Math.PI / 2, 0, 0]);
  rod(V(4.6, 2.2, 0), V(8.1, 3.9, 0), 0.17, spar, 0.07);

  // rigging
  const R = 0.035;
  rod(V(8.1, 3.9, 0), V(3.5, 7.3, 0), R, rope); rod(V(3.5, 7.3, 0), V(0.4, 10.1, 0), R, rope);
  rod(V(0.4, 10.1, 0), V(-2.7, 8.2, 0), R, rope); rod(V(-2.7, 8.2, 0), V(-5, top + 1.3, 0), R, rope);
  for (const [x, h] of [[0.4, 9.6], [3.5, 6.9], [-2.7, 7.8]]) for (const s of [1, -1]) {
    const u = (x - X0) / (X1 - X0);
    for (const dx of [-0.7]) rod(V(x, h, 0), pt(u + dx / 10.4, 1, s).add(V(0, 0.4, 0)), R, rope);
    for (let k = 2; k < 1; k += 1) { const a = V(x, h, 0), l = a.clone().lerp(pt(u - 0.096, 1, s), 1 - k), r = a.clone().lerp(pt(u - 0.019, 1, s), 1 - k); rod(l, r, R * 0.8, rope); }
  }
  // flag
  const flagM = mat({ map: canvasTex(512, 320, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); drawSkull(g, w / 2 - 20, h / 2 - 20, 1.0); }) });
  add(grid(30, 8, (u, v) => V(0.4 - 2.7 * u, 10.35 + v * 1.25 * (1 - u * 0.25) + u * 0.15, Math.sin(u * 7) * 0.3 * u), (u, v) => [1 - u, v]), flagM);
  rod(V(0.4, 10, 0), V(0.4, 11.75, 0), 0.06, spar);
  return ship;
}

export function render(color, size = 900) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.clippingPlanes = [new THREE.Plane(V(0, 1, 0), 0.55)];           // waterline
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#c98a5a', 1.6));
  const sun = new THREE.DirectionalLight('#fff4dc', 2.0); sun.position.set(9, 14, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -8 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#9fdcff', 0.8); rim.position.set(-10, 6, -8); scene.add(rim);
  const ship = buildShip(color); ship.rotation.y = -0.56; ship.scale.set(0.86, 1, 1.18); scene.add(ship);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.set(0, 9.5, 30); cam.lookAt(0, 4.9, 0);
  renderer.render(scene, cam);

  // cartoon outline
  const out = document.createElement('canvas'); out.width = out.height = size;
  const g = out.getContext('2d'), sil = document.createElement('canvas'); sil.width = sil.height = size;
  const s = sil.getContext('2d'); s.drawImage(renderer.domElement, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#1d0f08'; s.fillRect(0, 0, size, size);
  for (let a = 0; a < 16; a++) g.drawImage(sil, Math.cos(a / 16 * 6.283) * 8, Math.sin(a / 16 * 6.283) * 8);
  g.drawImage(renderer.domElement, 0, 0);
  renderer.dispose();
  return out.toDataURL('image/png');
}
