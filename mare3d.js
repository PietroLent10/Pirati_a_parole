// Scena 3D della TV: mare, cielo, isole, navi e cannonate.
// La logica resta in tv.js: qui si disegna soltanto, seguendo la disposizione del DOM.
// Se il browser non regge il 3D, tv.js usa le immagini 2D.
import * as THREE from 'three';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';
import { buildShip } from './nave3d.js';

const COLORS = { rosso: '#f0303f', nero: '#3a3d4d', verde: '#2fb457', viola: '#9150e8', blu: '#2b86f0', arancio: '#ff8a1f', rosa: '#ff55ac', turchese: '#12bfb0', giallo: '#ffd21f', bianco: '#f2f3f8', azzurro: '#5fd8ff', lime: '#a6e22e', bordeaux: '#8e1238', notte: '#2a2f8f', marrone: '#8a5a33' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));

const FOV = 35, PITCH = 10 * Math.PI / 180, HORIZON = '#d8f3ff';
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HORIZON, 350, 1100);
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 3000);
camera.position.set(0, 30, 0);
camera.rotation.x = -PITCH;

scene.add(new THREE.HemisphereLight('#ffffff', '#c98a5a', 1.6));
const sun = new THREE.DirectionalLight('#fff1d0', 2.0);
sun.position.set(30, 50, 40);
scene.add(sun);

/* ---------- cielo ---------- */
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const horizonY = 0.5 - Math.tan(PITCH) / (2 * Math.tan(FOV * Math.PI / 360)); // frazione dall'alto
scene.background = paint(1024, 1024, (g, w, h) => {
  const hz = horizonY * h;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#1f7fe0'); sky.addColorStop(0.65, '#7cc8ff'); sky.addColorStop(1, HORIZON);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(w * 0.82, hz * 0.45, 8, w * 0.82, hz * 0.45, 150);
  glow.addColorStop(0, '#fffbe0'); glow.addColorStop(0.2, '#ffe27a'); glow.addColorStop(1, 'rgba(255,226,122,0)');
  g.fillStyle = glow; g.fillRect(0, 0, w, hz);
});

/* ---------- mare ---------- */
const time = { value: 0 };
const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1400, 1, 1), new THREE.ShaderMaterial({
  uniforms: { time, haze: { value: new THREE.Color(HORIZON) } },
  vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `
    uniform float time; uniform vec3 haze; varying vec3 w;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float d = clamp(-w.z / 700., 0., 1.);
      vec3 col = mix(vec3(.015, .22, .50), vec3(.05, .62, .78), smoothstep(.03, .75, d));
      vec2 p = w.xz * vec2(.11, .22);
      float n = noise(p + vec2(time * .35, time * .12)) * .65 + noise(p * 2.3 - vec2(time * .4, 0.)) * .35;
      col += vec3(.02, .09, .11) * smoothstep(.45, .75, n);
      col = mix(col, vec3(.75, .97, 1.), smoothstep(.035, .0, abs(n - .66)) * .55 * (1. - d));
      col = mix(col, haze, smoothstep(.55, 1., d));
      gl_FragColor = vec4(col, 1.);
    }`,
}));
sea.rotation.x = -Math.PI / 2;
sea.position.z = -650;
scene.add(sea);

/* ---------- isole, nuvole, gabbiani ---------- */
const steps = new THREE.DataTexture(new Uint8Array([130, 130, 130, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1);
steps.needsUpdate = true;
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps, ...o });
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }

const sand = toon('#ffdc8a'), jungle = toon('#2fae54'), jungle2 = toon('#1f8c49'), trunk = toon('#9a6232'), rock = toon('#8d8fa6');
const ball = new THREE.SphereGeometry(1, 18, 12);
function palm(parent, x, y, z, s, lean) {
  const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(s); parent.add(p);
  mesh(new THREE.CylinderGeometry(0.35, 0.6, 9, 7), trunk, p, lean * 1.2, 4.5, 0).rotation.z = -lean * 0.28;
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Group(); leaf.position.set(lean * 2.4, 9, 0); leaf.rotation.y = i * Math.PI / 3; p.add(leaf);
    const l = mesh(ball, i % 2 ? jungle : jungle2, leaf, 2.4, -0.2, 0); l.scale.set(2.8, 0.25, 0.8); l.rotation.z = -0.35;
  }
}
function island(x, z, s) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
  mesh(ball, sand, g).scale.set(30, 3.2, 14);
  mesh(ball, jungle, g, -6, 2, -2).scale.set(14, 9, 8);
  mesh(ball, jungle2, g, 7, 2, -3).scale.set(11, 6, 7);
  mesh(new THREE.ConeGeometry(7, 15, 7), rock, g, -10, 8, -7);
  palm(g, 15, 1.5, 3, 1.1, 1); palm(g, 20, 1, 1, 0.8, -1); palm(g, -20, 1.5, 3, 0.9, -1);
}
function viewX(fraction, z) { return (fraction - 0.5) * 2 * Math.tan(FOV * Math.PI / 360) * -z * (16 / 9); }
island(viewX(0.08, -520), -520, 2); island(viewX(0.66, -760), -760, 1.5); island(viewX(0.95, -430), -430, 1.3);

const white = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
const clouds = Array.from({ length: 7 }, (_, i) => {
  const c = new THREE.Group(); scene.add(c);
  for (let k = 0; k < 6; k++) mesh(ball, white, c, k * 11 - 28 + rand(-3, 3), rand(-1, 5), rand(-4, 4)).scale.set(rand(9, 16), rand(5, 10), 8);
  c.position.set(-650 + i * 220 + rand(-60, 60), rand(105, 165), -900);
  c.scale.set(1, 0.75, 1);
  return c;
});
const gullMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
const gulls = Array.from({ length: 5 }, (_, i) => {
  const g = new THREE.Group(); scene.add(g);
  const wings = [-1, 1].map((s) => {
    const geo = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(s * 4, 0.3, 0.3), V(0, -0.4, 1.2)]);
    return mesh(geo, gullMat, g);
  });
  return { g, wings, phase: i * 1.7, x: rand(-200, 200), y: rand(48, 75), speed: rand(8, 16) };
});

/* ---------- navi ---------- */
const protos = {};
const outlineMat = new THREE.MeshBasicMaterial({ color: '#1d0f08', side: THREE.BackSide });
outlineMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.09;'); };

// unisce i pezzi con lo stesso materiale: poche chiamate di disegno anche con 15 navi
function prototype(name) {
  if (protos[name]) return protos[name];
  const src = buildShip(COLORS[name]);
  src.updateMatrixWorld(true);
  const buckets = new Map();
  src.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    const key = m.map ? m.map.uuid : m.color.getHexString() + m.emissive.getHexString();
    if (!buckets.has(key)) buckets.set(key, { m, list: [] });
    buckets.get(key).list.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  const g = new THREE.Group();
  for (const { m, list } of buckets.values()) {
    const geo = mergeGeometries(list);
    g.add(new THREE.Mesh(geo, m));
    if (!m.transparent) g.add(Object.assign(new THREE.Mesh(geo, outlineMat), { name: 'outline' }));
  }
  return (protos[name] = g);
}

const foamTex = paint(256, 128, (g) => {
  const r = g.createRadialGradient(128, 64, 20, 128, 64, 128);
  r.addColorStop(0, 'rgba(255,255,255,.0)'); r.addColorStop(0.55, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.save(); g.translate(0, 0); g.fillStyle = r; g.fillRect(0, 0, 256, 128); g.restore();
});
const puffTex = paint(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

let ships = [];
const shipLayer = new THREE.Group(); scene.add(shipLayer);
const fx = []; // effetti a tempo: { obj, t, life, step }

function set(items) {
  shipLayer.clear();
  for (const e of fx.splice(0)) scene.remove(e.obj);
  ships = items.map((it, i) => {
    const root = new THREE.Group(), roll = new THREE.Group();
    const model = prototype(it.color).clone();
    model.position.y = 0.55;
    model.rotation.y = it.flip ? Math.PI + 0.56 : -0.56;
    model.scale.set(0.86, 1, 1.18);
    roll.add(model); root.add(roll);
    const foam = mesh(new THREE.PlaneGeometry(12, 4.6), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.75, depthWrite: false }), root, 0, 0.12, 0.6);
    foam.rotation.x = -Math.PI / 2;
    const bubble = mesh(ball, new THREE.MeshBasicMaterial({ color: '#8fc4ff', transparent: true, opacity: 0.34, depthWrite: false }), root, 0, 4.5, 0);
    bubble.scale.set(7.4, 7, 5.6); bubble.visible = false;
    shipLayer.add(root);
    return { ...it, root, roll, bubble, foam, phase: i * 1.3, sink: 0, hitAt: -9 };
  });
}

// posa la nave dove sta il riquadro HTML corrispondente
const ray = new THREE.Raycaster(), water = new THREE.Plane(V(0, 1, 0), 0);
function place(s) {
  const r = s.hull.getBoundingClientRect();
  if (!r.width) return;
  const nx = ((r.left + r.width / 2) / innerWidth) * 2 - 1;
  const ny = 1 - ((r.top + r.height * 0.89) / innerHeight) * 2;
  ray.setFromCamera({ x: nx, y: ny }, camera);
  const hit = ray.ray.intersectPlane(water, V());
  if (!hit) return;
  const depth = -hit.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const perPixel = (2 * depth * Math.tan(FOV * Math.PI / 360)) / innerHeight;
  s.root.position.copy(hit);
  s.root.scale.setScalar((r.height * 0.82 * perPixel) / 12.6);
  s.root.rotation.y = 0;
}

const find = (node) => ships.find((s) => s.node === node);
const mast = (s, y = 3.5) => s.root.position.clone().add(V(0, y * s.root.scale.y, 0));

function puff(pos, color, size, life, vel, gravity = 0) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false }));
  m.position.copy(pos); m.scale.setScalar(size); scene.add(m);
  fx.push({ obj: m, t: 0, life, step: (k, dt) => { vel.y -= gravity * dt; m.position.addScaledVector(vel, dt); m.scale.setScalar(size * (1 + k)); m.material.opacity = 1 - k * k; } });
}
function burst(pos, scale, colors, n, speed, gravity) {
  for (let i = 0; i < n; i++) puff(pos, colors[i % colors.length], rand(1, 2.4) * scale, rand(0.45, 0.9), V(rand(-1, 1), rand(-0.2, 1.3), rand(-1, 1)).multiplyScalar(speed * scale), gravity * scale);
}

function fire(fromNode, toNode, ms) {
  const a = find(fromNode), b = find(toNode);
  if (!a || !b) return;
  const p0 = mast(a, 2.2), p1 = mast(b), arc = p0.distanceTo(p1) * 0.22 + 4 * a.root.scale.x;
  burst(p0, a.root.scale.x, ['#ffffff', '#e8e8ee', '#ffb020'], 9, 4, 0);
  a.hitAt = -clock.elapsedTime; // negativo = rinculo
  const cb = mesh(ball, toon('#22232c'), scene);
  cb.position.copy(p0); cb.scale.setScalar(0.9 * a.root.scale.x);
  let last = 0;
  fx.push({ obj: cb, t: 0, life: ms / 1000, step: (k) => {
    cb.position.lerpVectors(p0, p1, k); cb.position.y += Math.sin(Math.PI * k) * arc;
    cb.scale.setScalar(THREE.MathUtils.lerp(a.root.scale.x, b.root.scale.x, k) * 0.9);
    if (k - last > 0.06) { last = k; puff(cb.position, '#cfd3da', cb.scale.x * 1.4, 0.35, V()); }
  } });
}

function hit(node, blocked) {
  const s = find(node);
  if (!s) return;
  const k = s.root.scale.x;
  if (blocked) return burst(mast(s), k, ['#bfe0ff', '#ffffff'], 14, 7, 0);
  s.hitAt = clock.elapsedTime;
  burst(mast(s), k, ['#ffdd33', '#ff8a1f', '#ff4022', '#55565f'], 22, 8, 6);
  burst(mast(s, 0.3), k, ['#ffffff', '#bff2ff'], 14, 9, 22);
}

/* ---------- ciclo ---------- */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let slow = 0, quality = 2, stuck = 0;
function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.1), t = clock.elapsedTime;
  time.value = t;
  clouds.forEach((c) => { c.position.x += dt * 6; if (c.position.x > 750) c.position.x = -750; });
  for (const b of gulls) {
    b.x += dt * b.speed; if (b.x > 230) b.x = -230;
    b.g.position.set(b.x, b.y + Math.sin(t + b.phase) * 3, -260);
    b.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(t * 7 + b.phase) * 0.5; });
  }
  const battle = !document.getElementById('battle').hidden;
  shipLayer.visible = battle;
  if (battle) for (const s of ships) {
    place(s);
    const sunk = s.node.classList.contains('sunk');
    s.sink = THREE.MathUtils.clamp(s.sink + (sunk ? dt * 0.6 : -dt * 3), 0, 1);
    const shake = s.hitAt > 0 ? Math.max(0, 1 - (t - s.hitAt) * 2) : Math.max(0, 1 - (t + s.hitAt) * 3) * 0.4;
    s.roll.position.y = Math.sin(t * 1.6 + s.phase) * 0.28 * (1 - s.sink) - s.sink * 4.6;
    s.roll.rotation.z = Math.sin(t * 1.2 + s.phase) * 0.035 + Math.sin(t * 28) * 0.16 * shake + s.sink * 0.55;
    s.roll.rotation.x = Math.sin(t * 0.9 + s.phase) * 0.03 + s.sink * 0.25;
    s.roll.rotation.y = Math.sin(t * 0.5 + s.phase) * 0.09;
    s.bubble.visible = s.node.classList.contains('shielded') && !sunk;
    s.bubble.material.opacity = 0.28 + Math.sin(t * 8) * 0.08;
    s.foam.scale.setScalar(1 + Math.sin(t * 2.4 + s.phase) * 0.06);
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i];
    e.t += dt;
    const k = e.t / e.life;
    if (k >= 1) { scene.remove(e.obj); fx.splice(i, 1); } else e.step(k, dt);
  }
  renderer.render(scene, camera);
  // ancora a scatti anche al minimo: si passa alle immagini 2D
  stuck = !quality && raw > 0.09 && !document.hidden ? stuck + 1 : Math.max(0, stuck - 1);
  if (stuck > 60) {
    document.body.classList.remove('in3d');
    delete window.Mare;
    renderer.dispose();
    return;
  }
  // TV lenta: meno risoluzione, poi niente contorni
  slow = raw > 0.05 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 40 && quality > 0) {
    slow = 0; quality--;
    renderer.setPixelRatio(quality ? 1 : 0.7);
    if (!quality) outlineMat.visible = false;
    resize();
  }
  requestAnimationFrame(frame);
}
frame();

document.body.classList.add('in3d');
window.Mare = { set, fire, hit };
dispatchEvent(new Event('mare-pronto'));
