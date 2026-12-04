// 3D-rendered background scenery: floating islands with craggy undersides, mossy tops,
// ruined towers, trees and waterfalls. Rendered once into the parallax layers.
import { THREE, getRenderer, getEnv, renderScene } from './r3.js';
import { photo } from '../art/photos.js';

const TAU = Math.PI * 2;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const G = {};
function geos() {
  if (G.sphere) return G;
  G.sphere = new THREE.SphereGeometry(1, 14, 10);
  G.cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  G.box = new THREE.BoxGeometry(1, 1, 1);
  G.cone = new THREE.ConeGeometry(1, 1, 7);
  return G;
}
function M(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o }); }

// Photographed stone, rock and moss (CC0, see assets/textures) on the islands once the pictures
// have loaded; plain colours until then. The pictures are near neutral, so `color` tints them.
const texBase = {}, texRep = {};
function ptex(key, rx, ry, colour = true) {
  const im = photo(key); if (!im) return null;
  const id = `${key}/${rx}/${ry}`;
  if (texRep[id] && texRep[id].image === im) return texRep[id];
  if (!texBase[key] || texBase[key].image !== im) {
    const b = new THREE.Texture(im); b.wrapS = b.wrapT = THREE.RepeatWrapping; b.anisotropy = 4;
    if (colour) b.colorSpace = THREE.SRGBColorSpace;
    b.needsUpdate = true; texBase[key] = b;
  }
  const t = texBase[key].clone(); t.repeat.set(rx, ry); t.needsUpdate = true;
  return (texRep[id] = t);
}
// material with a photographed surface: kind = 'stone' | 'rock' | 'moss'
function PM(kind, color, rx = 1, ry = 1, o = {}) {
  const map = ptex(kind, rx, ry);
  if (!map) return M(color, o);
  const k = kind === 'moss' ? 2.9 : 2.3, nrm = kind === 'moss' ? null : ptex(kind + '_n', rx, ry, false);
  return new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(1.3, 1.3), color: new THREE.Color(color).multiplyScalar(k), roughness: 0.92, ...o });
}

// craggy rock that narrows to a point below the island
function underside(R, depth, r, colTop, colLow) {
  const rings = 6, seg = 11, pos = [], col = [], idx = [], uv = [], TILE = 150;
  const a = new THREE.Color(colTop), b = new THREE.Color(colLow), c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, rad = R * Math.pow(1 - t, 0.62) * (i === rings ? 0.02 : 1);
    for (let k = 0; k < seg; k++) {
      const an = (k / seg) * TAU, j = i === 0 ? 1 : 0.8 + r() * 0.42;
      pos.push(Math.cos(an) * rad * j, -t * depth * (0.9 + r() * 0.2), Math.sin(an) * rad * j * 0.8);
      uv.push(pos[pos.length - 3] / TILE, pos[pos.length - 2] / TILE);
      c.copy(a).lerp(b, t).multiplyScalar(0.85 + r() * 0.3); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const p0 = i * seg + k, p1 = i * seg + (k + 1) % seg, p2 = p0 + seg, p3 = p1 + seg;
    idx.push(p0, p1, p2, p1, p3, p2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const map = ptex('rock', 1, 1);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial(map
    ? { vertexColors: true, flatShading: true, roughness: 0.95, map, normalMap: ptex('rock_n', 1, 1, false), normalScale: new THREE.Vector2(1.2, 1.2), color: new THREE.Color(2.3, 2.3, 2.3) }
    : { vertexColors: true, flatShading: true, roughness: 0.95 }));
}

let fallTex = null;
function waterfall(w, h) {
  if (!fallTex) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(240,252,255,0.98)'); gr.addColorStop(0.6, 'rgba(225,246,255,0.6)'); gr.addColorStop(1, 'rgba(225,246,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 256);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + (i % 3) * 0.12})`; g.fillRect(2 + i * 4.3, 0, 1.4, 256); }
    fallTex = new THREE.CanvasTexture(c); fallTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false }));
  m.position.y = -h / 2;
  return m;
}

function tower(P, r, hgt, rad, broken) {
  const G_ = geos(), g = new THREE.Group(), st = PM('stone', P.stone, 2, 1), stD = M(P.stoneDark);
  const body = new THREE.Mesh(G_.cyl, PM('stone', P.stone, 4, Math.max(1, Math.round(hgt / (rad * 1.57))))); body.scale.set(rad, hgt, rad); body.position.y = hgt / 2; g.add(body);
  for (let k = 1; k < hgt / (rad * 1.1); k++) { const band = new THREE.Mesh(G_.cyl, stD); band.scale.set(rad * 1.03, 1.6, rad * 1.03); band.position.y = k * rad * 1.1; g.add(band); }
  const top = new THREE.Mesh(G_.cyl, st); top.scale.set(rad * 1.22, rad * 0.35, rad * 1.22); top.position.y = hgt + rad * 0.1; g.add(top);
  const n = 8;
  for (let k = 0; k < n; k++) {
    if (broken && k % 3 === 0) continue;
    const an = (k / n) * TAU, cr = new THREE.Mesh(G_.box, st);
    cr.scale.set(rad * 0.42, rad * (0.4 + r() * 0.25), rad * 0.3); cr.position.set(Math.cos(an) * rad * 1.08, hgt + rad * 0.48, Math.sin(an) * rad * 1.08); cr.rotation.y = -an + Math.PI / 2; g.add(cr);
  }
  for (let k = 0; k < Math.max(1, Math.floor(hgt / (rad * 2.6))); k++) { const w = new THREE.Mesh(G_.box, M(P.window, P.windowGlow ? { emissive: P.windowGlow, emissiveIntensity: 1.6 } : {})); w.scale.set(rad * 0.34, rad * 0.62, 2); w.position.set((r() - 0.5) * rad * 0.5, hgt * 0.38 + k * rad * 2.2, rad * 0.99); g.add(w); }
  const moss = new THREE.Mesh(G_.sphere, M(P.moss)); moss.scale.set(rad * 1.1, rad * 0.3, rad * 1.1); moss.position.y = hgt + rad * 0.32; if (!broken) g.add(moss);
  return g;
}
function tree(P, r, s) {
  const G_ = geos(), g = new THREE.Group();
  const tr = new THREE.Mesh(G_.cyl, M(P.trunk)); tr.scale.set(s * 0.09, s * 0.7, s * 0.09); tr.position.y = s * 0.35; tr.rotation.z = (r() - 0.5) * 0.25; g.add(tr);
  for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(G_.sphere, PM('moss', k % 2 ? P.leaf : P.leafHi, 3, 2)); const q = s * (0.3 + r() * 0.16); f.scale.set(q, q * 0.82, q); f.position.set((r() - 0.5) * s * 0.55, s * (0.68 + r() * 0.34), (r() - 0.5) * s * 0.4); g.add(f); }
  return g;
}

function island(P, r, R, o) {
  const G_ = geos(), g = new THREE.Group();
  g.add(underside(R, R * (1.15 + r() * 0.6), r, P.rock, P.rockLow));
  const top = new THREE.Mesh(G_.cyl, PM('moss', P.moss, 5, 5)); top.scale.set(R * 1.03, R * 0.14, R * 0.84); top.position.y = R * 0.03; g.add(top);
  for (let k = 0; k < 14; k++) {      // lumpy moss rim with drips
    const an = (k / 14) * TAU, b = new THREE.Mesh(G_.sphere, PM('moss', k % 3 ? P.moss : P.mossHi, 2, 2)), q = R * (0.13 + r() * 0.1);
    b.scale.set(q, q * (0.6 + r() * 0.9), q); b.position.set(Math.cos(an) * R * 0.98, R * 0.02 - q * 0.3, Math.sin(an) * R * 0.8); g.add(b);
  }
  const nT = o.towers ?? 2;
  for (let k = 0; k < nT; k++) { const t = tower(P, r, R * (0.55 + r() * 0.85), R * (0.13 + r() * 0.07), r() > 0.6); t.position.set((k - (nT - 1) / 2) * R * 0.52 + (r() - 0.5) * R * 0.15, R * 0.08, (r() - 0.5) * R * 0.5); g.add(t); }
  for (let k = 0; k < (o.trees ?? 2); k++) { const t = tree(P, r, R * (0.42 + r() * 0.3)); t.position.set((r() - 0.5) * R * 1.5, R * 0.08, (r() - 0.3) * R * 0.5); g.add(t); }
  if (o.arch) {
    const st = PM('stone', P.stone, 1, 2);
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(G_.box, st); p.scale.set(R * 0.1, R * 0.5, R * 0.1); p.position.set(o.arch * R + sd * R * 0.2, R * 0.33, R * 0.35); g.add(p); }
    const lin = new THREE.Mesh(G_.box, st); lin.scale.set(R * 0.56, R * 0.1, R * 0.12); lin.position.set(o.arch * R, R * 0.62, R * 0.35); g.add(lin);
  }
  if (o.fall) { const wf = waterfall(R * 0.16, R * 3.2); wf.position.set(o.fall * R, R * 0.06, R * 0.86); g.add(wf); }
  if (o.portal !== undefined) {      // a ring of old stone with turquoise magic alive inside it
    const pr = R * 0.3, ring = new THREE.Mesh(new THREE.TorusGeometry(pr, pr * 0.2, 10, 28), PM('stone', P.stone, 8, 1));
    ring.position.set(o.portal * R, R * 0.08 + pr * 1.1, R * 0.3); g.add(ring);
    const glowM = new THREE.MeshBasicMaterial({ color: 0x5ff6e6, transparent: true, opacity: 0.92 });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.84, 28), glowM); disc.position.copy(ring.position); disc.position.z -= 1; g.add(disc);
    const core = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xe8fffb, transparent: true, opacity: 0.85 })); core.position.copy(ring.position); core.position.z += 0.5; g.add(core);
  }
  return g;
}

// spec: { seed, pitch, islands: [[x, y, R, opts]], palette, light: { key, keyI, dir:[x,y,z], sky, ground, hemiI }, tint: [r,g,b,a] }
export function islandsImage(w, h, scale, spec) {
  if (/[?&]art2d/.test(location.search) || !getRenderer()) return null;
  try {
    const r = rng(spec.seed || 1), scene = new THREE.Scene(), L = spec.light;
    scene.environment = getEnv(); scene.environmentIntensity = 0.25;
    const key = new THREE.DirectionalLight(L.key, L.keyI); key.position.set(L.dir[0], L.dir[1], L.dir[2]); scene.add(key);
    scene.add(new THREE.HemisphereLight(L.sky, L.ground, L.hemiI));
    const pitch = spec.pitch ?? 0.22;
    for (const [x, y, R, o] of spec.islands) {
      for (const dx of [-w, 0, w]) {            // repeat across the seam so the layer tiles
        if (x + dx < -R * 1.6 || x + dx > w + R * 1.6) continue;
        const rr = rng((spec.seed || 1) * 97 + Math.round(x) * 13 + Math.round(y));
        const is = island(spec.palette, rr, R, o || {});
        is.position.set(x + dx, -y, 0); is.rotation.y = (rr() - 0.5) * 0.5;
        const tilt = new THREE.Group(); tilt.position.copy(is.position); is.position.set(0, 0, 0); tilt.rotation.x = pitch; tilt.add(is);
        scene.add(tilt);
      }
    }
    const cam = new THREE.OrthographicCamera(0, w, 0, -h, 1, 4000); cam.position.set(0, 0, 2000);
    const gl = renderScene(scene, cam, w * scale, h * scale);
    const out = document.createElement('canvas'); out.width = gl.width; out.height = gl.height;
    const g = out.getContext('2d'); g.drawImage(gl, 0, 0);
    if (spec.tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${spec.tint[0]},${spec.tint[1]},${spec.tint[2]},${spec.tint[3]})`; g.fillRect(0, 0, out.width, out.height); }
    scene.traverse((o) => { if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); });
    return out;
  } catch (e) {
    console.warn('3D scenery failed', e);
    return null;
  }
}

// Compile the island shaders ahead of time (in the background where the browser can), so the
// first level does not wait for them.
export function prewarmScenery() {
  const r = getRenderer();
  if (!r || !r.compileAsync || /[?&]art2d/.test(location.search)) return Promise.resolve();
  try {
    const scene = new THREE.Scene();
    scene.environment = getEnv(); scene.environmentIntensity = 0.25;
    scene.add(new THREE.DirectionalLight(0xffffff, 2)); scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1));
    let a = 7; const rr = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
    scene.add(island(PALETTES.day, rr, 100, { towers: 1, trees: 1, fall: 0.2, arch: 0.3, portal: 0.1 }));
    const cam = new THREE.OrthographicCamera(-300, 300, 300, -300, 1, 4000); cam.position.set(0, 0, 2000);
    return r.compileAsync(scene, cam).catch(() => {});
  } catch (e) { return Promise.resolve(); }
}

export const PALETTES = {
  // world 1 in sunset light: warm sandstone, mauve rock, lush green
  gold: { rock: 0xa98a8e, rockLow: 0x624a78, moss: 0x5fbb3a, mossHi: 0xc9ea5c, stone: 0xe6cba4, stoneDark: 0xa58a7c, window: 0x3c2c4a, trunk: 0x6a4a30, leaf: 0x3d9a3a, leafHi: 0x90d44c },
  day: { rock: 0x8f8a9e, rockLow: 0x5a5672, moss: 0x6fb844, mossHi: 0xb6e06a, stone: 0xc9c2b4, stoneDark: 0x8e8896, window: 0x3a3f5a, trunk: 0x6a4a30, leaf: 0x3f9a3c, leafHi: 0x7fc94e },
  dusk: { rock: 0x9a6a6a, rockLow: 0x5a3550, moss: 0xb0b84a, mossHi: 0xe8d870, stone: 0xd9a888, stoneDark: 0x9a6860, window: 0x4a2a40, trunk: 0x6a3a30, leaf: 0x9a8a3a, leafHi: 0xd6b84a },
  sea: { rock: 0x4f93a0, rockLow: 0x1f4a66, moss: 0x3fae9a, mossHi: 0x8fe6c8, stone: 0x86bcbc, stoneDark: 0x4f8490, window: 0x16405a, trunk: 0xff9a8a, leaf: 0xff6f9c, leafHi: 0xffb04a },
  night: { rock: 0x4a4a8a, rockLow: 0x24204e, moss: 0x2f9a8a, mossHi: 0x6ad8c0, stone: 0x5c5a9a, stoneDark: 0x3a3870, window: 0xffd27a, windowGlow: 0xffb84a, trunk: 0x2a2450, leaf: 0x2a6a7a, leafHi: 0x3f9aa0 },
};
