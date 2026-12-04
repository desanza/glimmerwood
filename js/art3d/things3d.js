// Monsters, pickups and level objects as 3D models, rendered once at start-up into the same
// sprite sheets the game already uses (same keys, frame sizes and anchors as js/art/sprites.js).
import { THREE, getRenderer, addLights, renderScene, mat, fuzzy, ball, capsule, at, shadows } from './r3.js';
import { addTex, bake, view } from '../engine/view.js';
import { prewarmTerrain } from './terrain3d.js';
import { GLTFLoader } from '../../lib/three-addons/GLTFLoader.js';

const TAU = Math.PI * 2;
let scene = null, lights = null;

function stage() {
  if (scene) return scene;
  scene = new THREE.Scene();
  lights = addLights(scene, 1, 190);
  return scene;
}

// Render `n` frames of size fw x fh (logical px, anchor ox, oy from the top-left) into one sheet.
// build(i) returns an Object3D whose origin sits at the anchor; +X is "facing", +Y is up.
function sheet3d(game, key, fw, fh, n, ox, oy, build, o = {}) {
  const r = getRenderer();
  if (!r) return false;
  const s = o.scale || Math.max(2, view.artScale);
  const sc = stage();
  const out = document.createElement('canvas');
  out.width = Math.round(fw * s) * n; out.height = Math.round(fh * s);
  const g = out.getContext('2d');
  const pitch = o.pitch === undefined ? 0.13 : o.pitch, d = 400, cy = o.cy === undefined ? (oy - fh / 2) : o.cy;
  const top = oy - cy * Math.cos(pitch);
  const cam = new THREE.OrthographicCamera(-ox, fw - ox, top, top - fh, 1, 1200);
  cam.position.set(0, cy + d * Math.sin(pitch), d * Math.cos(pitch));
  cam.lookAt(0, cy, 0);
  for (let i = 0; i < n; i++) {
    const obj = build(i);
    if (o.shadows !== false) shadows(obj);
    sc.add(obj);
    const c = renderScene(sc, cam, fw * s, fh * s);
    g.drawImage(c, Math.round(i * fw * s), 0);
    sc.remove(obj);
    obj.traverse((m) => { if (m.geometry && m.geometry.userData.own) m.geometry.dispose(); });
  }
  out.s = s; out.ox = ox; out.oy = oy; out.lw = fw; out.lh = fh;
  addTex(game, key, out);
  if (n > 1 || o.frames) {
    const tex = game.textures.get(key);
    for (let i = 0; i < n; i++) tex.add(i, 0, Math.round(i * fw * s), 0, Math.round(fw * s), Math.round(fh * s));
  }
  return true;
}

// ---------------------------------------------------------------- shared bits
const white = mat(0xffffff, { roughness: 0.12 }), dark = mat(0x16102a, { roughness: 0.15 }), glintM = new THREE.MeshBasicMaterial({ color: 0xffffff });
const tooth = mat(0xfff6e0, { roughness: 0.3 });
function eye(r, iris = 0x3aa8ff, lidColor = null, lidAngle = 0.1) {
  const g = new THREE.Group();
  g.add(ball(r, white));
  g.add(at(ball(1, mat(iris, { roughness: 0.2, emissive: iris, emissiveIntensity: 0.15 }), r * 0.28, r * 0.62, r * 0.62), r * 0.8, 0, 0));
  g.add(at(ball(1, dark, r * 0.22, r * 0.34, r * 0.34), r * 0.92, 0, 0));
  g.add(at(ball(r * 0.15, glintM), r * 0.98, r * 0.28, r * 0.22));
  if (lidColor !== null) {
    const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 20, 10, 0, TAU, 0, Math.PI * 0.42), fuzzy(lidColor));
    lid.rotation.z = -lidAngle; g.add(lid);
  }
  return g;
}
function cone(r, h, material, seg = 14) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material); m.geometry.userData.own = true; return m; }
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
let _glow = null;
function glow(color, size, opacity = 0.7) {
  _glow = _glow || glowTex();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  s.scale.set(size, size, 1);
  return s;
}

// Procedural stone and wood surfaces (colour + bump) so blocks catch the light like carved rock.
function noiseCanvas(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); return c; }
let _stone = null, _wood = null;
function stoneMaps() {
  if (_stone) return _stone;
  const rnd = (() => { let a = 12345; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const col = noiseCanvas(256, (g, S) => {
    g.fillStyle = '#a79c8c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { const v = 120 + rnd() * 90; g.fillStyle = `rgba(${v + 14},${v + 6},${v - 8},${0.1 + rnd() * 0.18})`; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 6 + rnd() * 26, 4 + rnd() * 16, rnd() * 3, 0, TAU); g.fill(); }
    for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(40,34,44,0.55)'; g.lineWidth = 1 + rnd() * 1.6; g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.2) * 34; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(110,170,70,${0.12 + rnd() * 0.2})`; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 8 + rnd() * 22, 5 + rnd() * 12, rnd() * 3, 0, TAU); g.fill(); }
  });
  const bump = noiseCanvas(256, (g, S) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 500; i++) { const v = Math.floor(70 + rnd() * 120); g.fillStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.2})`; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 3 + rnd() * 18, 2 + rnd() * 12, rnd() * 3, 0, TAU); g.fill(); }
    for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1.5 + rnd() * 2; g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.2) * 34; g.lineTo(x, y); } g.stroke(); }
  });
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bm = new THREE.CanvasTexture(bump); bm.wrapS = bm.wrapT = THREE.RepeatWrapping;
  return (_stone = { map, bm });
}
function stone(tint = 0xffffff, bumpScale = 2.2) { const m = stoneMaps(); return new THREE.MeshStandardMaterial({ map: m.map, bumpMap: m.bm, bumpScale, color: tint, roughness: 0.92 }); }
function woodMaps() {
  if (_wood) return _wood;
  let a = 777; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const col = noiseCanvas(256, (g, S) => {
    g.fillStyle = '#cf9a60'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { const y = rnd() * S; g.strokeStyle = `rgba(${90 + rnd() * 50},${54 + rnd() * 30},${24 + rnd() * 16},${0.14 + rnd() * 0.22})`; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 14, S * 0.7, y + (rnd() - 0.5) * 14, S, y + (rnd() - 0.5) * 8); g.stroke(); }
    for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(50,28,12,0.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 9, 5, 0, 0, TAU); g.stroke(); }
  });
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return (_wood = { map });
}
function wood(tint = 0xffffff) { const m = woodMaps(); return new THREE.MeshStandardMaterial({ map: m.map, bumpMap: m.map, bumpScale: 1.2, color: tint, roughness: 0.7 }); }
function box(w, h, d, material) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 1, 1, 1), material); m.geometry.userData.own = true; return m; }
function cyl(rt, rb, h, material, seg = 24) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material); m.geometry.userData.own = true; return m; }
function torus(r, tube, material, arc = TAU) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 28, arc), material); m.geometry.userData.own = true; return m; }
function leaf(len, wid, color = 0x4fae36, tipColor = 0xd8c948) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(len * 0.32, wid * 0.66, len, 0); s.quadraticCurveTo(len * 0.32, -wid * 0.66, 0, 0);
  const g = new THREE.ShapeGeometry(s, 8); g.userData.own = true;
  const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(color), b = new THREE.Color(tipColor), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) / len; p.setZ(i, -0.02 * p.getX(i) * p.getX(i) + Math.abs(p.getY(i)) * 0.25); c.copy(a).lerp(b, t * t); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }));
}

// ---------------------------------------------------------------- monsters
function blinker(i) {
  const flat = i === 4, ph = (i / 4) * TAU, g = new THREE.Group(), body = new THREE.Group();
  const red = fuzzy(0xc81e34), redD = fuzzy(0x7d1024);
  body.add(at(ball(1, red, 21, 19.5, 19.5), 0, 24, 0));
  body.add(at(ball(1, fuzzy(0xf0604a), 13, 9, 14), 6, 15, 0));
  for (const z of [9, -9]) { const h = cone(4.4, 15, mat(0xfff0cf, { roughness: 0.35 })); h.position.set(-3, 43, z); h.rotation.set(z > 0 ? 0.45 : -0.45, 0, 0.3); body.add(h); }
  const e = eye(12.5, 0x2f9cff, 0xa01428, flat ? 1.5 : 0.05); e.position.set(11, 28, 0); body.add(e);
  const grin = torus(6.5, 1.1, mat(0x3a0a14), Math.PI); grin.rotation.set(0, Math.PI / 2, Math.PI); grin.position.set(17.2, 16.5, 0); body.add(grin);
  for (const z of [-4, 0, 4]) { const t = cone(1.5, 3.6, tooth, 8); t.position.set(18.4, 13.2 + Math.abs(z) * 0.5, z); t.rotation.z = Math.PI; body.add(t); }
  body.position.y = flat ? 0 : Math.abs(Math.sin(ph)) * 1.6;
  if (flat) body.scale.set(1.22, 0.42, 1.22);
  g.add(body);
  [1, -1].forEach((sd, k) => { const a = ph + k * Math.PI; g.add(at(ball(1, redD, 7.6, 4.6, 5.8), 3 + Math.sin(a) * 6, 4.6 + (flat ? 0 : Math.max(0, Math.cos(a)) * 4), sd * 8.5)); });
  g.rotation.y = -0.8;
  return g;
}

function gobblerBody(open, armWave, crown = false) {
  const body = new THREE.Group();
  const pur = fuzzy(0x6a2ec8), purD = fuzzy(0x3c1688);
  body.add(at(ball(1, pur, 27, 26, 25), 0, 30, 0));
  body.add(at(ball(1, fuzzy(0x8f5cf0), 17, 12, 18), 4, 44, 0));
  const spikeM = [mat(0xff8a3a, { roughness: 0.4 }), mat(0xff4f7a, { roughness: 0.4 })];
  for (let k = -4; k <= 3; k++) for (const z of [-9, 0, 9]) {
    const a = Math.PI / 2 + 0.25 + k * 0.3, len = (z === 0 ? 13 : 10) - Math.abs(k) * 0.7;
    const sp = cone(4.2, len, spikeM[(k + 4 + (z ? 1 : 0)) % 2], 10);
    const rr = 25 * Math.sqrt(Math.max(0.2, 1 - (z * z) / 700));
    sp.position.set(Math.cos(a) * (rr + len * 0.35), 30 + Math.sin(a) * (rr + len * 0.35), z);
    sp.rotation.z = a - Math.PI / 2; sp.rotation.x = z * 0.035; body.add(sp);
  }
  for (const z of [8.5, -8.5]) { const e = eye(8.6, 0xffc12e, 0x4a1a98, 0.55); e.position.set(17.5, 42, z); e.rotation.y = z > 0 ? -0.3 : 0.3; body.add(e); }
  // big mouth: dark cavity, tongue, two rows of teeth
  const cav = at(ball(1, mat(0x4a0a1c, { roughness: 0.6 }), 9, 5 + 9 * open, 15.5), 20.5, 25 - 3 * open, 0); body.add(cav);
  body.add(at(ball(1, mat(0xff6a9a, { roughness: 0.4 }), 5.5, 2.6, 7.5), 24, 20 - 7 * open, 0));
  for (let k = -3; k <= 3; k++) {
    const z = k * 4.2, x = 27.2 - Math.abs(k) * 1.5;
    const up = cone(1.9, 5.2, tooth, 8); up.position.set(x, 27.5 + 5.5 * open - Math.abs(k) * 0.8, z); up.rotation.z = Math.PI; body.add(up);
    if (k % 2 === 0) { const lo = cone(1.7, 4.4, tooth, 8); lo.position.set(x - 0.5, 20 - 9.5 * open + Math.abs(k) * 0.6, z); body.add(lo); }
  }
  [1, -1].forEach((sd) => {
    const arm = new THREE.Group(); arm.position.set(6, 28, sd * 23);
    arm.add(at(capsule(3.6, 9, pur), 0, -6, 0)); arm.add(at(ball(4.6, pur), 0, -13, 0));
    arm.rotation.set(-sd * (1.0 + armWave * 0.35), 0, 0.9 + armWave * 0.4 * sd); body.add(arm);
  });
  for (const z of [10, -10]) body.add(at(ball(1, purD, 9, 5, 7), 3, 5, z));
  if (crown) {
    const gold = mat(0xf5c02c, { metalness: 0.85, roughness: 0.25 }), c = new THREE.Group();
    c.add(cyl(13, 12, 6, gold, 20));
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, sp = cone(3.2, 9, gold, 4); sp.position.set(Math.cos(a) * 11.4, 7, Math.sin(a) * 11.4); c.add(sp); }
    [[0xff3a6a, 0], [0x3ad8ff, 2.1], [0x7aff6a, 4.2]].forEach(([col, a]) => c.add(at(ball(2.3, mat(col, { roughness: 0.1, emissive: col, emissiveIntensity: 0.5 })), Math.cos(a + 0.5) * 12.6, 0.5, Math.sin(a + 0.5) * 12.6)));
    c.position.set(-3, 58.5, 0); c.rotation.z = 0.16; body.add(c);
  }
  return body;
}
function gobbler(i) {
  const ph = (i / 4) * TAU, g = new THREE.Group();
  const b = gobblerBody(0.55 + Math.sin(ph * 2) * 0.3, Math.sin(ph));
  b.position.y = Math.abs(Math.sin(ph)) * 1.4;
  g.add(b); g.rotation.y = -0.42;
  return g;
}
function king(i) {
  const g = new THREE.Group(), b = gobblerBody(i === 0 ? 1 : 0.12, i === 0 ? 0.6 : -0.4, true);
  b.scale.setScalar(4.3); b.position.set(-22, -22, 0);
  g.add(b); g.rotation.y = -0.5;
  return g;
}

function whirlie(i) {
  const g = new THREE.Group(), brass = mat(0xd79a36, { metalness: 0.85, roughness: 0.3 });
  g.add(ball(1, fuzzy(0xe07a2a), 15.5, 15, 15));
  const band = torus(15.3, 1.6, brass); band.rotation.x = Math.PI / 2; band.position.y = -5; g.add(band);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.add(at(ball(1.3, brass), Math.cos(a) * 15.6, -5, Math.sin(a) * 15.6)); }
  const e = eye(9.4, 0x35d0e8, 0x9a4a14, 0.3); e.position.set(9.2, 1.5, 0); g.add(e);
  g.add(at(cyl(1.3, 1.3, 9, brass, 10), 0, 19, 0)); g.add(at(ball(2.4, brass), 0, 24, 0));
  const prop = new THREE.Group(); prop.position.y = 24; prop.rotation.y = (i / 3) * (Math.PI / 1.5) + 0.3;
  for (const sd of [1, -1]) { const bl = at(ball(1, mat(0xf2e3c0, { roughness: 0.4 }), 10.5, 0.9, 3.4), sd * 11, 0, 0); bl.rotation.x = sd * 0.35; prop.add(bl); }
  g.add(prop);
  const blur = ball(1, new THREE.MeshBasicMaterial({ color: 0xfff6dd, transparent: true, opacity: 0.22, depthWrite: false }), 21, 0.7, 21); blur.position.y = 24; g.add(blur);
  for (const z of [5, -5]) { g.add(at(capsule(1.2, 5, brass), -2, -17.5, z)); g.add(at(ball(1, brass, 3.4, 1.8, 2.4), -0.5, -21.5, z)); }
  g.rotation.y = -0.4;
  return g;
}

function urchin(i) {
  const g = new THREE.Group(), pulse = 1 + Math.sin((i / 3) * TAU) * 0.12, spike = mat(0x3a1f5a, { roughness: 0.4 }), tipM = mat(0xff5aa0, { roughness: 0.4, emissive: 0xff2f7a, emissiveIntensity: 0.6 });
  g.add(ball(13, fuzzy(0x2a1846)));
  const n = 34, ga = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < n; k++) {            // spikes spread evenly over the ball
    const y = 1 - (k / (n - 1)) * 2, rr = Math.sqrt(1 - y * y), th = k * ga, dx = Math.cos(th) * rr, dz = Math.sin(th) * rr;
    if (dx > 0.55 && Math.abs(y) < 0.45 && dz > -0.2) continue;       // leave room for the face
    const len = (13 + (k % 3) * 3) * pulse, c = cone(2.6, len, spike, 6), dir = new THREE.Vector3(dx, y, dz);
    c.position.copy(dir).multiplyScalar(11 + len / 2); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(c);
    const tp = ball(1.5, tipM); tp.position.copy(dir).multiplyScalar(11 + len); g.add(tp);
  }
  for (const z of [4.6, -4.6]) { const e = eye(4.8, 0xffd23a, 0x2a1846, 0.5); e.position.set(10.5, 1.5, z); e.rotation.y = z > 0 ? -0.35 : 0.35; g.add(e); }
  g.rotation.y = -0.6;
  return g;
}
function jelly(i) {
  const g = new THREE.Group(), ph = (i / 3) * TAU, sq = 1 + Math.sin(ph) * 0.12;
  const domeM = new THREE.MeshStandardMaterial({ color: 0xff7ac8, emissive: 0xc02a8a, emissiveIntensity: 0.55, roughness: 0.2, transparent: true, opacity: 0.9 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, 0, TAU, 0, Math.PI * 0.56), domeM); dome.geometry.userData.own = true;
  dome.scale.set(17 * sq, 16 / sq, 17 * sq); g.add(dome);
  const rim = torus(15.6 * sq, 2.2, mat(0xffc0e8, { emissive: 0xff6ab8, emissiveIntensity: 0.5, roughness: 0.3 })); rim.rotation.x = Math.PI / 2; rim.position.y = -2.5; g.add(rim);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU, x0 = Math.cos(a) * 10, z0 = Math.sin(a) * 10;
    for (let j = 0; j < 4; j++) g.add(at(ball(1, mat(0xffa0dc, { emissive: 0xd0409a, emissiveIntensity: 0.4, roughness: 0.4 }), 2.3 - j * 0.35, 5, 2.3 - j * 0.35), x0 + Math.sin(ph + j * 0.9 + k) * 2.6, -7 - j * 8, z0));
  }
  for (const z of [5.5, -5.5]) g.add(at(ball(2.5, dark), 12.5, 3.5, z));
  g.add(at(glow(0xff8ad0, 44, 0.4), 0, 0, -10));
  g.rotation.y = -0.5;
  return g;
}

// ---------------------------------------------------------------- pickups
function seed(sc = 1) {
  const g = new THREE.Group(), pts = [];
  for (const [x, y] of [[0, -13], [5, -10.5], [9, -4], [9.6, 2], [7, 8], [3.2, 12], [0, 13.2]]) pts.push(new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(18), 26); geo.userData.own = true;
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffc22a, metalness: 0.55, roughness: 0.22, emissive: 0xb86a00, emissiveIntensity: 0.55 })));
  const hi = at(ball(1, new THREE.MeshBasicMaterial({ color: 0xfff7d0, transparent: true, opacity: 0.85 }), 1.6, 4.2, 1.4), 4.4, 2.5, 6.6); hi.rotation.z = 0.3; g.add(hi);
  [[0.9, 1], [2.3, -1]].forEach(([a, sd]) => { const l = leaf(9.5, 6.5, 0x3f9a34, 0xa8e05a); l.position.set(0, 12.4, 0); l.rotation.set(0, sd * 0.3, a); g.add(l); });
  const gl = glow(0xffd24a, 38, 0.5); gl.position.z = -8; g.add(gl);
  g.scale.setScalar(sc);
  return g;
}
function gem() {
  const g = new THREE.Group(), geo = new THREE.OctahedronGeometry(12, 0); geo.userData.own = true;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xff4f9c, roughness: 0.06, metalness: 0.2, flatShading: true, emissive: 0xa0185c, emissiveIntensity: 0.7 }));
  m.scale.set(0.86, 1.16, 0.86); m.rotation.y = 0.5; g.add(m);
  const gl = glow(0xff7ac0, 46, 0.55); gl.position.z = -10; g.add(gl);
  return g;
}
function heartMesh(color, emissive = 0x5a0010, o = {}) {
  const s = new THREE.Shape();
  s.moveTo(0, -9); s.bezierCurveTo(-13, 0, -11, 11, -4.5, 10); s.bezierCurveTo(-1.5, 9.6, 0, 7.5, 0, 5.5);
  s.bezierCurveTo(0, 7.5, 1.5, 9.6, 4.5, 10); s.bezierCurveTo(11, 11, 13, 0, 0, -9);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: true, bevelThickness: 3, bevelSize: 2.6, bevelSegments: 5, curveSegments: 14 }); geo.userData.own = true; geo.center();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.08, emissive, emissiveIntensity: 0.5, ...o }));
}
function heart(sc = 1, on = true) {
  const g = new THREE.Group(), m = on ? heartMesh(0xff2a52) : heartMesh(0x3a2a48, 0x000000, { roughness: 0.7 });
  m.rotation.y = -0.35; g.add(m);
  if (on && sc >= 1) { const gl = glow(0xff6a8a, 38, 0.4); gl.position.z = -10; g.add(gl); }
  g.scale.setScalar(sc);
  return g;
}
function critterBall(col) {
  const g = new THREE.Group();
  g.add(ball(6.2, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.5 })));
  for (const z of [2.3, -2.3]) g.add(at(ball(1.25, dark), 5.2, 0.8, z));
  return g;
}
function jar() {
  const g = new THREE.Group(), w = wood(0xb07a4a);
  g.add(at(torus(4.2, 1.1, mat(0x9a9aa6, { metalness: 0.9, roughness: 0.3 })), 0, -4, 0));
  g.add(at(cyl(13, 14, 7, w), 0, -11.5, 0));
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfefff, transparent: true, opacity: 0.32, roughness: 0.04, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const body = at(capsule(17, 24, glass), 0, -40, 0); g.add(body);
  [[0xffe36a, -6, -50, 3], [0x9ef07a, 6, -47, -3], [0xff9ad6, 0, -35, 4]].forEach(([c, x, y, z]) => { const cb = critterBall(c); cb.position.set(x, y, z); g.add(cb); });
  const hi = at(ball(1, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }), 1.8, 11, 1.5), -9, -36, 14); g.add(hi);
  g.add(at(cyl(12, 10, 5, w), 0, -70.5, 0));
  g.add(at(glow(0xbff4ff, 46, 0.3), 0, -42, -12));
  g.rotation.y = -0.3;
  return g;
}
function critter(i) {
  const col = [0xffe36a, 0x9ef07a, 0xff9ad6][i], g = critterBall(col);
  for (const sd of [1, -1]) { const wg = at(ball(1, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), 3.6, 5.2, 0.6), -1.5, 5.5, sd * 4.5); wg.rotation.x = sd * 0.7; g.add(wg); }
  g.add(at(glow(col, 19, 0.5), 0, 0, -6));
  g.rotation.y = -0.4;
  return g;
}

// weapon pickups
function bladePickup() {
  const g = new THREE.Group(), steel = mat(0xe6eef8, { metalness: 0.9, roughness: 0.18 }), gold = mat(0xf2c038, { metalness: 0.85, roughness: 0.25 });
  g.add(at(box(6.5, 30, 2, steel), 0, 9, 0));
  const tip = cone(3.3, 8, steel, 4); tip.position.y = 28; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.35; g.add(tip);
  g.add(at(box(18, 3.6, 4, gold), 0, -7, 0)); g.add(at(cyl(2.1, 2.1, 11, wood(0xd0a070), 10), 0, -14, 0)); g.add(at(ball(3.2, gold), 0, -21, 0));
  g.add(at(glow(0x8fe8ff, 44, 0.45), 0, 4, -8));
  g.rotation.z = -0.7;
  return g;
}
function bowPickup() {
  const g = new THREE.Group(), w = wood(0xd6a468), steel = mat(0xdfe7f0, { metalness: 0.85, roughness: 0.25 });
  g.add(at(box(34, 4.4, 4.4, w), -1, 0, 0));
  const limb = torus(15, 1.8, wood(0xb07a44), 2.5); limb.rotation.z = -1.25; limb.position.set(6, 0, 0); g.add(limb);
  for (const sd of [1, -1]) { const str = cyl(0.45, 0.45, 20, mat(0xffffff), 6); str.position.set(1, sd * 7.3, 0); str.rotation.z = sd * 0.75; g.add(str); }
  const bolt = cyl(0.9, 0.9, 26, steel, 8); bolt.rotation.z = Math.PI / 2; bolt.position.set(4, 2.6, 0); g.add(bolt);
  const tip = cone(2.2, 6, steel, 6); tip.rotation.z = -Math.PI / 2; tip.position.set(19, 2.6, 0); g.add(tip);
  g.add(at(glow(0xffc86a, 44, 0.45), 0, 2, -8));
  g.rotation.z = 0.35;
  return g;
}

// Animated monsters from model files (KayKit skeletons, CC0): the walk cycle and a hit pose are
// rendered into a sprite sheet once the model has loaded. Until then levels use a drawn stand-in.
// frames: [[clip name, time in seconds], ...]; by default 8 steps of the walk and one hit pose.
// o.show: non-skinned parts to keep (a hat, say); o.fh / o.oy: a taller frame.
function glbSheet(game, key, gltf, px, k = 1, o = {}) {
  const model = gltf.scene; model.scale.setScalar(px * k);
  model.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; if (!m.isSkinnedMesh) m.visible = !!(o.show && o.show.test(m.name)); } });
  const holder = new THREE.Group(); holder.add(model); holder.rotation.y = Math.PI / 2 - 0.45;
  const mixer = new THREE.AnimationMixer(model);
  const clip = (n) => THREE.AnimationClip.findByName(gltf.animations, n);
  let frames = o.frames;
  if (!frames) {
    const walk = clip('Walking_A') ? 'Walking_A' : 'Running_A', dur = clip(walk).duration;
    frames = []; for (let i = 0; i < 8; i++) frames.push([walk, (i / 8) * dur]); frames.push([clip('Hit_A') ? 'Hit_A' : walk, 0.14]);
  }
  const acts = {};
  for (const [name] of frames) if (!acts[name] && clip(name)) { const a = mixer.clipAction(clip(name)); a.play(); a.setEffectiveTimeScale(0); a.setEffectiveWeight(0); acts[name] = a; }
  const fh = o.fh || 116, oy = o.oy || 110;
  sheet3d(game, key, Math.round(100 * k), Math.round(fh * k), frames.length, Math.round(50 * k), Math.round(oy * k), (i) => {
    const [name, time] = frames[i];
    for (const n in acts) acts[n].setEffectiveWeight(n === name ? 1 : 0);
    if (acts[name]) acts[name].time = Math.min(time, acts[name].getClip().duration - 0.001);
    mixer.update(0);
    return holder;
  }, { pitch: 0.1, scale: k > 1 ? view.artScale : undefined });
}
let monstersLoading = null, gameRef = null;
const monsterFiles = [];      // downloaded skeleton models waiting to be rendered into sheets
// Downloads the skeleton models. Their sprite sheets are rendered later (renderMonsterSheets),
// behind a loading screen, so nothing stutters while a menu is showing.
export function loadMonsters(game) {
  if (game) gameRef = game;
  if (monstersLoading) return monstersLoading;
  if (/[?&]art2d/.test(location.search) || !getRenderer()) return (monstersLoading = Promise.resolve(false));
  monstersLoading = Promise.all([['skeleton3d', 'Skeleton_Minion', 39], ['skeletonW3d', 'Skeleton_Warrior', 44], ['skeletonM3d', 'Skeleton_Mage', 40]].map(([key, file, px]) => new Promise((resolve) => {
    new GLTFLoader().load(new URL(`../../assets/models/${file}.glb`, import.meta.url).href,
      (gltf) => { monsterFiles.push({ key, gltf, px }); resolve(true); }, undefined, () => resolve(false));
  })));
  return monstersLoading;
}
export function renderMonsterSheets() {
  if (!gameRef) return;
  for (const m of monsterFiles.splice(0)) {
    try {
      if (m.key === 'skeletonM3d') {
        // the Bone Mage: frames 0-3 idle, 4-7 casting, 8 hit
        glbSheet(gameRef, m.key, m.gltf, m.px, 1, { show: /Hat/, fh: 140, oy: 134, frames: [['Idle', 0], ['Idle', 0.27], ['Idle', 0.54], ['Idle', 0.8], ['Spellcast_Shoot', 0.08], ['Spellcast_Shoot', 0.26], ['Spellcast_Shoot', 0.42], ['Spellcast_Shoot', 0.6], ['Hit_A', 0.14]] });
      } else {
        glbSheet(gameRef, m.key, m.gltf, m.px); if (m.key === 'skeletonW3d') glbSheet(gameRef, 'boss3d', m.gltf, m.px, 1.85);
      }
    } catch (e) { console.warn('monster sheet failed', m.key, e); }
  }
}

// ---------------------------------------------------------------- level objects
function pad(i) {
  const g = new THREE.Group(), on = i === 1;
  g.add(at(cyl(40, 44, 9, stone(0xbfc6d6)), 0, 4.5, 0));
  g.add(at(cyl(35, 38, 5, stone(0x8a93ab)), 0, 11, 0));
  const em = new THREE.MeshStandardMaterial({ color: 0x8ff4ff, emissive: 0x2fd8ff, emissiveIntensity: on ? 3.2 : 1.5, roughness: 0.3 });
  for (const [r, t] of [[29, 2.6], [18.5, 2.3], [8.5, 2.2]]) { const ring = torus(r, t, em); ring.rotation.x = Math.PI / 2; ring.position.y = 13.6; g.add(ring); }
  g.add(at(ball(1, em, 3.6, 2.2, 3.6), 0, 14, 0));
  g.add(at(glow(0x6fe8ff, on ? 62 : 48, on ? 0.75 : 0.4), 0, 24, 10));
  return g;
}
function bloom(i) {   // checkpoint: a bud that opens into a glowing flower
  const g = new THREE.Group(), on = i === 1, stem = mat(0x3f8f34, { roughness: 0.6 });
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(3, 26, 0), new THREE.Vector3(-1, 54, 0), new THREE.Vector3(9, 80, 0)]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 2.6, 8), stem); tube.geometry.userData.own = true; g.add(tube);
  [[4, 24, 0.5, 20], [0, 46, 2.5, 17], [2, 12, 2.9, 14]].forEach(([x, y, a, len]) => { const l = leaf(len, 10, 0x2f7f2e, 0x8fd04a); l.position.set(x, y, 0); l.rotation.z = a; g.add(l); });
  const headG = new THREE.Group(); headG.position.set(9, 82, 0); g.add(headG);
  if (!on) {
    headG.add(ball(1, fuzzy(0x4f9a3a), 9, 12.5, 9));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, p = leaf(15, 8, 0x3f8f34, 0xe85a9a); p.position.set(Math.cos(a) * 5, -9, Math.sin(a) * 5); p.rotation.order = 'YXZ'; p.rotation.set(0, Math.PI / 2 - a, Math.PI / 2 - 0.25); headG.add(p); }
  } else {
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, p = leaf(24, 13, 0xf0257a, 0xff9fd0); p.rotation.z = a; p.position.z = (k % 2) * 1.5; headG.add(p); }
    headG.add(at(ball(1, new THREE.MeshStandardMaterial({ color: 0xffe36a, emissive: 0xffb400, emissiveIntensity: 1.6, roughness: 0.4 }), 7.5, 7.5, 5), 0, 0, 3));
    headG.add(at(glow(0xffe08a, 44, 0.6), 0, 0, 8));
    headG.rotation.y = -0.25;
  }
  return g;
}
function gate() {
  const g = new THREE.Group(), st = stone(0xd8d2c6, 3.2), stD = stone(0xa8a2a0, 3.2), moss = fuzzy(0x5aa83a);
  for (const sd of [-1, 1]) {
    for (let k = 0; k < 5; k++) { const b = box(40 - (k % 2) * 3, 37, 40, k % 2 ? stD : st); b.position.set(sd * 84 + (k % 2 ? sd * 1.5 : 0), 19 + k * 38, 0); b.rotation.y = (k % 2 ? 0.06 : -0.05) * sd; g.add(b); }
    g.add(at(ball(1, moss, 24, 8, 22), sd * 84, 193, 0));
  }
  for (let k = 0; k <= 8; k++) {      // arch of wedge stones
    const a = Math.PI * (k / 8), b = box(40, 34, 40, k % 2 ? st : stD);
    b.position.set(-Math.cos(a) * 84, 196 + Math.sin(a) * 72, 0); b.rotation.z = a - Math.PI / 2; g.add(b);
  }
  g.add(at(ball(1, moss, 46, 9, 22), 0, 286, 0));
  for (const [x, y, len, a] of [[-70, 210, 26, -1.9], [-96, 150, 20, -2.4], [72, 232, 24, -1.3], [98, 120, 20, -0.8], [-60, 262, 18, -2.2], [40, 276, 20, -1.1]]) { const l = leaf(len, 11, 0x2f7f2e, 0x9fd84a); l.position.set(x, y, 21); l.rotation.z = a; g.add(l); }
  // the glowing way out
  const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d');
  const gr = q.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.35, 'rgba(255,226,130,0.95)'); gr.addColorStop(0.75, 'rgba(120,230,200,0.6)'); gr.addColorStop(1, 'rgba(120,230,200,0)');
  q.fillStyle = gr; q.fillRect(0, 0, 256, 256);
  q.strokeStyle = 'rgba(255,255,255,0.75)'; q.lineWidth = 5; q.beginPath(); for (let t = 0; t < 26; t += 0.1) { const r = t * 4.4; q.lineTo(128 + Math.cos(t) * r, 128 + Math.sin(t) * r); } q.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(150, 250), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); portal.geometry.userData.own = true;
  portal.position.set(0, 126, -6); g.add(portal);
  g.rotation.y = -0.16;
  return g;
}
function sign() {
  const g = new THREE.Group(), w = wood(0xffe2b4), wD = wood(0xc49364);
  g.add(at(cyl(4.2, 4.8, 62, wD, 10), 0, 31, -3));
  for (let k = 0; k < 3; k++) { const pl = box(104 - (k === 1 ? 0 : 5), 15, 6, w); pl.position.set(k === 1 ? 0 : (k ? 2 : -2), 61 + k * 16, 0); pl.rotation.z = (k - 1) * 0.012; g.add(pl); }
  for (const [x, y] of [[-44, 62], [44, 62], [-44, 94], [44, 94]]) g.add(at(ball(1.9, mat(0x4a3a30, { metalness: 0.7, roughness: 0.4 })), x, y, 3.4));
  g.add(at(ball(1, fuzzy(0x5aa83a), 14, 4, 5), -34, 102, 1));
  g.rotation.y = -0.1;
  return g;
}
function crate(w, h, d, crack) {
  const g = new THREE.Group(), st = stone(0xcfc4ae, 3);
  g.add(box(w, h, d, st));
  if (crack) for (const [x, y, len, a] of [[-6, 6, 22, 0.9], [7, -4, 18, -0.6], [-2, -10, 14, 2.4]]) { const c = box(len, 1.6, 0.6, mat(0x2a2030)); c.position.set(x, y, d / 2 + 0.2); c.rotation.z = a; g.add(c); }
  return g;
}
function mover() {
  const g = new THREE.Group();
  g.add(at(box(140, 16, 44, stone(0xc8d0de)), 72, -9, 0));
  g.add(at(ball(1, fuzzy(0x5aa83a), 64, 4.5, 20), 72, -1.5, 0));
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, TAU, Math.PI / 2, Math.PI / 2), stone(0x8088a0)); under.scale.set(64, 28, 20); under.position.set(72, -17, 0); g.add(under);
  const em = new THREE.MeshStandardMaterial({ color: 0x8ff4ff, emissive: 0x2fd8ff, emissiveIntensity: 2.6 });
  for (const x of [34, 72, 110]) { g.add(at(ball(3.2, em), x, -23, 17)); g.add(at(glow(0x6fe8ff, 30, 0.6), x, -23, 20)); }
  return g;
}

// ---------------------------------------------------------------- public
// The list of 3D sheets. At start-up they are queued and rendered a few frames apart once the
// title is showing (shaders compile in the background where the browser supports it), so the
// game opens sooner. Play flushes whatever is left before a level starts.
function tasks(game) {
  const T3 = (key, fw, fh, n, ox, oy, build, o) => ({ key, run: () => sheet3d(game, key, fw, fh, n, ox, oy, build, o), probe: () => build(0) });
  return [
    T3('acorn', 48, 52, 1, 24, 28, () => seed(1), { pitch: 0.05 }),
    T3('icon_acorn', 30, 30, 1, 15, 16, () => seed(0.6), { pitch: 0.05 }),
    T3('icon_heart', 32, 30, 1, 16, 15, () => heart(0.82), { pitch: 0.02 }),
    T3('icon_heart_empty', 32, 30, 1, 16, 15, () => heart(0.82, false), { pitch: 0.02 }),
    T3('blinker', 72, 64, 5, 36, 62, blinker),
    T3('sign', 124, 116, 1, 62, 112, sign, { pitch: 0.1 }),
    T3('pad', 104, 62, 2, 52, 58, pad, { pitch: 0.32 }),
    T3('gem', 56, 60, 1, 28, 30, gem, { pitch: 0.05 }),
    T3('wpn_blade', 60, 64, 1, 30, 32, bladePickup, { pitch: 0.05 }),
    T3('wpn_bow', 60, 60, 1, 30, 30, bowPickup, { pitch: 0.05 }),
    T3('heart', 52, 48, 1, 26, 24, () => heart(1.25), { pitch: 0.02 }),
    { key: 'jar', probe: () => jar(), run: () => {
      sheet3d(game, 'jar', 56, 82, 1, 28, 0, jar, { pitch: 0.06 });
      const src = game.textures.get('jar').getSourceImage(), c = bake(30, 40, (g) => { g.drawImage(src, 0, 0, 30, 40); }, Math.max(2, view.artScale));
      c.ox = 15; c.oy = 20; addTex(game, 'icon_jar', c);
    } },
    T3('critter', 24, 24, 3, 12, 12, critter, { pitch: 0.05 }),
    T3('flag', 80, 124, 2, 26, 120, bloom, { pitch: 0.08 }),
    T3('gobbler', 84, 84, 4, 42, 82, gobbler),
    T3('urchin', 64, 64, 3, 32, 32, urchin, { pitch: 0.05 }),
    T3('jelly', 60, 80, 3, 30, 26, jelly, { pitch: 0.05 }),
    T3('whirlie', 76, 76, 3, 38, 44, whirlie),
    T3('breakable', 48, 48, 1, 0, 0, () => at(crate(46, 46, 30, true), 24, -24, 0), { pitch: 0.0 }),
    T3('crumble', 48, 30, 1, 0, 2, () => at(crate(46, 20, 30, true), 24, -11, 0), { pitch: 0.12 }),
    T3('mover', 148, 60, 1, 2, 6, mover, { pitch: 0.14 }),
    T3('gate', 260, 320, 1, 130, 312, gate, { pitch: 0.1, scale: view.artScale }),
  ];
}

let queue = [], pumping = false;
const TIMING = /[?&]timing/.test(location.search);
const runTask = (t) => { if (t.done) return; t.done = true; const t0 = performance.now(); try { t.run(); } catch (e) { console.warn('3D art failed for', t.key, e); } if (TIMING) console.log(`@@3d ${t.key} ${Math.round(performance.now() - t0)} ms`); };

export function make3DSprites(game, lazy = false) {
  if (/[?&]art2d/.test(location.search) || !getRenderer()) return false;
  queue = tasks(game);
  gameRef = game;
  loadMonsters(game);
  if (!lazy) flush3DSprites(); else pump();
  return true;
}

// render everything that is still waiting, right now
export function flush3DSprites() { for (const t of queue) runTask(t); queue = []; if (pumpResolve) pumpResolve(true); renderMonsterSheets(); }

let pumpResolve = null, pumpProgress = null;
const pumpPromise = new Promise((r) => { pumpResolve = r; });
// resolves when every queued sheet has been rendered
export const sheetsReady = () => pumpPromise;
export function onSheetProgress(fn) { pumpProgress = fn; }

async function pump() {
  if (pumping) return;
  pumping = true;
  const r = getRenderer(), pause = () => new Promise((res) => setTimeout(res, 0)), total = queue.length;
  let n = 0;
  for (const t of queue.slice()) {
    if (!t.done) {
      try {                                                // compile this sheet's shaders off the main thread when possible
        if (r.compileAsync) { const obj = t.probe(), sc = stage(); shadows(obj); sc.add(obj); const cam = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 900); cam.position.z = 400; await r.compileAsync(sc, cam); sc.remove(obj); }
      } catch (e) { /* fall through to the plain render */ }
      runTask(t);
      await pause();
    }
    n++; if (pumpProgress) pumpProgress(n / total);
  }
  queue = queue.filter((t) => !t.done);
  pumping = false;
  pumpResolve(true);
  prewarmTerrain();                                        // and get the ground shaders ready for the first level
}

export function makeKing3D(game) {
  if (/[?&]art2d/.test(location.search) || !getRenderer()) return false;
  try { return sheet3d(game, 'king', 300, 300, 2, 150, 280, king, { pitch: 0.08, scale: view.artScale, frames: true }); } catch (e) { console.warn('3D king failed', e); return false; }
}
