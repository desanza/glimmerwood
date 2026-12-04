// Parallax backdrop layers per theme, baked as tileable panels.
// Each layer: { key, p (x parallax), py (y parallax), y (panel top in screen space at base camera), w, h, depth, add?, alpha? }
import { bake, addTex as addTex0, view } from '../engine/view.js';
import { photo, photoCount } from './photos.js';
import { RNG, TAU, rgba, mixHex } from '../engine/util.js';
import * as P from './paint.js';
import { islandsImage as islandsImage0, PALETTES } from '../art3d/scenery3d.js';

const DAYLIGHT = { key: 0xfff0d8, keyI: 2.4, dir: [-600, 900, 700], sky: 0xcfe6ff, ground: 0x7a8aa8, hemiI: 0.95 };
const DUSKLIGHT = { key: 0xffc08a, keyI: 2.6, dir: [-300, 420, 800], sky: 0xffa8a0, ground: 0x5a3050, hemiI: 0.9 };
const SEALIGHT = { key: 0xc8f6ff, keyI: 2.2, dir: [-200, 1000, 500], sky: 0x7fd8e8, ground: 0x12405a, hemiI: 1.0 };
const NIGHTLIGHT = { key: 0xa8b8ff, keyI: 1.7, dir: [520, 800, 620], sky: 0x6a5ad8, ground: 0x1a1440, hemiI: 0.95 };

const SUNSETLIGHT = { key: 0xffd6a0, keyI: 2.7, dir: [-760, 520, 640], sky: 0xc8b4ff, ground: 0x8a6a9a, hemiI: 1.0 };

const W = 1600;
// Every layer is baked at (or close to) the screen's own resolution, so nothing is an enlarged,
// soft picture. Pure cloud layers stay at 1x: clouds are soft anyway and cost a lot to paint.
const SKY_S = view.artScale, FAR_S = Math.min(view.artScale, 1.25), MID_S = view.artScale, CLOUD_S = 1;
const TIMING = /[?&]timing/.test(location.search);
let lapT = 0;
const lap = (label) => { if (!TIMING) return; const t = performance.now(); console.log(`@@bd ${label} ${Math.round(t - lapT)} ms`); lapT = t; };
const addTex = (scene, key, canvas) => { lap(key); return addTex0(scene, key, canvas); };   // (with ?timing: how long each layer took to paint)
const islandsImage = (...a) => { if (!TIMING) return islandsImage0(...a); const t = performance.now(), c = islandsImage0(...a); console.log(`@@bd   islands ${Math.round(performance.now() - t)} ms`); return c; };

// A real sky photograph as the farthest layer: a wrap-around strip that drifts very slowly.
// Returns false (and adds nothing) when the picture has not loaded, so the caller paints a sky.
function photoSky(scene, L, key, o = {}) {
  const img = photo(key);
  if (!img) return false;
  const w = 2880, h = 760, s = Math.min(1.25, view.artScale * 0.84);
  addTex(scene, 'bg_skyp', bake(w, h, (g) => { g.drawImage(img, 0, 0, w, h); if (o.paint) o.paint(g, w, h); }, s));
  L.push({ key: 'bg_skyp', p: o.p ?? 0.035, py: 0, y: -20, w, h, depth: -101, drift: o.drift ?? 3, start: o.start || 0 });
  return true;
}

function sky(stops, sun, clouds, stars) {
  return bake(1280, 720, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 720);
    stops.forEach(([t, c]) => gr.addColorStop(t, c));
    g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    if (stars) {
      const R = new RNG(99);
      for (let i = 0; i < 160; i++) {
        const x = R.range(0, 1280), y = R.range(0, 470), r = R.range(0.6, 1.9);
        g.fillStyle = rgba('#ffffff', R.range(0.3, 0.95));
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
    }
    if (sun) {
      const sg = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.r);
      sg.addColorStop(0, rgba(sun.c, 1)); sg.addColorStop(0.12, rgba(sun.c, 0.85)); sg.addColorStop(0.4, rgba(sun.c, 0.25)); sg.addColorStop(1, rgba(sun.c, 0));
      g.fillStyle = sg; g.fillRect(0, 0, 1280, 720);
      if (sun.disc) { g.fillStyle = rgba(sun.disc, 1); g.beginPath(); g.arc(sun.x, sun.y, sun.discR || 46, 0, TAU); g.fill(); }
    }
    if (clouds) {
      const R = new RNG(7);
      for (let i = 0; i < clouds.n; i++) {
        const x = R.range(0, 1280), y = R.range(40, 300), s = R.range(60, 160);
        for (let j = 0; j < 6; j++) P.softEllipse(g, x + R.range(-s, s), y + R.range(-s * 0.2, s * 0.2), s * R.range(0.5, 0.9), s * 0.3, clouds.c, clouds.a);
      }
    }
  }, SKY_S);
}

// Backdrops are baked once per theme and kept under theme-specific texture keys.
const built = {};
export function makeBackdrop(scene, theme) {
  const t = theme || 'forest';
  const have = built[t];
  if (have && have.photos === photoCount() && have.layers.every((L) => scene.textures.exists(L.key))) return have;
  // only one world's backdrop is kept in memory (the layers are full-resolution now)
  for (const k of Object.keys(built)) { for (const L of built[k].layers) if (scene.textures.exists(L.key)) scene.textures.remove(L.key); delete built[k]; }
  lapT = performance.now();
  const bd = buildBackdrop(scene, t);
  lap('layers painted');
  for (const L of bd.layers) {
    const nk = `${L.key}@${t}`;
    let src = scene.textures.get(L.key).getSourceImage();
    src = softenFront(src, L);
    addTex(scene, nk, src);
    scene.textures.remove(L.key);
    L.key = nk;
  }
  lap('registered');
  bd.photos = photoCount();
  built[t] = bd;
  return bd;
}

// Everything behind the play area stays crisp. Only the leaves right in front of the lens are
// softened a little, dimmed and pushed out towards the edges of the screen, so they frame the
// picture without covering it: what hangs from the top moves up, what grows from the bottom moves down.
function softenFront(src, L) {
  if (!(L.depth >= 900)) return src;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  if (!('filter' in g)) return src;
  L.alpha = Math.min(L.alpha ?? 1, 0.86);
  const s = src.s || 1, W = src.width, H = src.height, h2 = Math.round(H / 2), up = Math.round(46 * s), down = Math.round(54 * s);
  let split = false;
  try {                                   // nothing crosses the middle of the layer: its two halves can move apart
    const row = src.getContext('2d').getImageData(0, h2, W, 1).data;
    split = true;
    for (let i = 3; i < row.length; i += 4) if (row[i] > 8) { split = false; break; }
  } catch (e) { split = false; }
  g.filter = `blur(${(1.6 * s).toFixed(1)}px) brightness(0.8) saturate(0.95)`;
  for (const dx of [-W, 0, W]) {           // wrap so the tiling stays seamless
    if (split) { g.drawImage(src, 0, 0, W, h2, dx, -up, W, h2); g.drawImage(src, 0, h2, W, H - h2, dx, h2 + down, W, H - h2); }
    else g.drawImage(src, dx, 0);
  }
  if (!split) L.y = (L.y || 0) + 54;
  c.s = src.s; c.ox = src.ox; c.oy = src.oy; c.lw = src.lw; c.lh = src.lh;
  return c;
}

function buildBackdrop(scene, theme) {
  if (theme === 'sky') return skyBackdrop(scene);
  if (theme === 'ruins') return ruinsBackdrop(scene);
  if (theme === 'festival') return festivalBackdrop(scene);
  if (theme === 'coast') return coastBackdrop(scene);
  if (theme === 'crypt') return cryptBackdrop(scene);
  return forestBackdrop(scene);
}

function forestBackdrop(scene) {
  const L = [];
  addTex(scene, 'bg_sky', sky([[0, '#5fc2dc'], [0.5, '#b6ecdc'], [0.82, '#f4f6cf'], [1, '#fff0c0']], { x: 960, y: 90, r: 620, c: '#fffbe6' }, { n: 7, c: '#ffffff', a: 0.22 }));
  L.push({ key: 'bg_sky', fixed: true, depth: -100 });

  addTex(scene, 'bg_far', bake(W, 620, (g) => {
    const hills = P.ridge(W, 300, 70, 11, [1, 2, 3, 5]);
    const gr = g.createLinearGradient(0, 200, 0, 620); gr.addColorStop(0, '#c4eedb'); gr.addColorStop(1, '#a6dcc6');
    P.fillRidge(g, hills, 620, gr);
    const R = new RNG(5);
    for (let x = -60; x < W + 60; x += 46) P.wrap(W, x, 60, (xx) => P.blobCluster(g, xx, 455 + R.range(-30, 25), R.range(40, 70), '#97d2b9', '#acdcc6', Math.floor(xx * 7) + 3, 7));
    g.fillStyle = '#97d2b9'; g.fillRect(0, 470, W, 160);
    const fog = g.createLinearGradient(0, 380, 0, 620); fog.addColorStop(0, rgba('#effff4', 0)); fog.addColorStop(1, rgba('#effff4', 0.75));
    g.fillStyle = fog; g.fillRect(0, 380, W, 240);
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.07, py: 0.04, y: 110, w: W, h: 620, depth: -90 });

  addTex(scene, 'bg_tall', bake(W, 980, (g) => {
    const R = new RNG(21);
    for (let i = 0; i < 6; i++) {
      const x = 120 + i * 270 + R.range(-50, 50), w = R.range(34, 62);
      P.wrap(W, x, 220, (xx) => {
        P.trunk(g, xx, 980, 1040, w, '#8cc8b2', '#6aa892', i * 13 + 1, { taper: 0.75, lean: R.range(-0.04, 0.04) });
      });
    }
    for (let x = 0; x < W + 100; x += 120) P.wrap(W, x, 200, (xx) => P.blobCluster(g, xx, R.range(10, 90), R.range(110, 170), '#93cfb7', '#aedfc9', Math.floor(xx) + 77, 8));
    const fog = g.createLinearGradient(0, 560, 0, 980); fog.addColorStop(0, rgba('#e9fff1', 0)); fog.addColorStop(1, rgba('#e9fff1', 0.85));
    g.fillStyle = fog; g.fillRect(0, 560, W, 420);
  }, MID_S));
  L.push({ key: 'bg_tall', p: 0.2, py: 0.1, y: -200, w: W, h: 980, depth: -80 });

  // light rays (additive, gently swaying)
  addTex(scene, 'bg_ray', bake(260, 900, (g) => P.lightRay(g, 260, 900, '#fff4c8'), 0.5));
  L.push({ key: 'bg_ray', ray: true, p: 0.12, items: [{ x: 300, r: 0.32, a: 0.5 }, { x: 640, r: 0.36, a: 0.38 }, { x: 1020, r: 0.3, a: 0.45 }, { x: 1450, r: 0.38, a: 0.35 }], y: -120, depth: -75 });

  addTex(scene, 'bg_mid', bake(W, 900, (g) => {
    const R = new RNG(33);
    // ruins silhouettes
    P.pillar(g, 380, 900, 420, 64, '#78ab9c', '#8fc2b2', '#5f9384', 3);
    P.pillar(g, 520, 900, 300, 60, '#78ab9c', '#8fc2b2', '#5f9384', 4);
    g.fillStyle = '#78ab9c'; g.fillRect(340, 470, 230, 34);
    P.pillar(g, 1220, 900, 360, 56, '#78ab9c', '#8fc2b2', '#5f9384', 6);
    for (let i = 0; i < 7; i++) {
      const x = 90 + i * 230 + R.range(-40, 40), w = R.range(22, 36);
      P.wrap(W, x, 200, (xx) => P.trunk(g, xx, 900, 1000, w, '#4f9a84', '#2f6e5c', 50 + i, { taper: 0.7 }));
    }
    for (let x = 0; x < W + 100; x += 95) P.wrap(W, x, 160, (xx) => P.blobCluster(g, xx, R.range(-10, 70), R.range(90, 140), '#4c9c80', '#66b394', Math.floor(xx) + 5, 9));
    for (let i = 0; i < 16; i++) { const vx = R.range(0, W); P.wrap(W, vx, 20, (xx) => P.vine(g, xx, R.range(20, 90), R.range(140, 320), '#3a8a6c', '#4fa682', Math.floor(xx))); }
    // bushes at the bottom
    for (let x = 0; x < W + 80; x += 70) P.wrap(W, x, 120, (xx) => P.blobCluster(g, xx, 840 + R.range(-20, 20), R.range(60, 90), '#4a9878', '#5dab88', Math.floor(xx) + 91, 7));
    g.fillStyle = '#4a9878'; g.fillRect(0, 860, W, 40);
    const fog = g.createLinearGradient(0, 600, 0, 900); fog.addColorStop(0, rgba('#e6fff0', 0)); fog.addColorStop(1, rgba('#e6fff0', 0.55));
    g.fillStyle = fog; g.fillRect(0, 600, W, 300);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.4, py: 0.2, y: -150, w: W, h: 900, depth: -70 });

  addTex(scene, 'bg_near', bake(W, 520, (g) => {
    const R = new RNG(44);
    for (let i = 0; i < 5; i++) { const x = R.range(0, W); P.wrap(W, x, 120, (xx) => P.trunk(g, xx, 520, 620, R.range(26, 40), '#2c6a54', '#1b4a3b', 70 + i, { taper: 0.85 })); }
    for (let x = 0; x < W + 80; x += 60) P.wrap(W, x, 110, (xx) => P.blobCluster(g, xx, 400 + R.range(-30, 30), R.range(55, 85), '#2f7a5a', '#3f9270', Math.floor(xx) + 17, 8));
    for (let i = 0; i < 14; i++) { const x = R.range(0, W); P.wrap(W, x, 60, (xx) => P.fern(g, xx, 470, R.range(60, 100), '#2b7553', 300 + i, '#1f5a40')); }
    const mc = [['#ff7a4a', '#c43d22'], ['#ff6ab0', '#b0306f'], ['#ffb03c', '#c86a1c']];
    for (let i = 0; i < 6; i++) {
      const x = R.range(0, W), c = mc[i % 3];
      P.wrap(W, x, 60, (xx) => { P.mushroom(g, xx, 470, R.range(22, 34), c[0], c[1], true, i); P.mushroom(g, xx + 26, 470, R.range(12, 18), c[0], c[1], true, i + 9); });
    }
    g.fillStyle = '#245c47'; g.fillRect(0, 460, W, 60);
  }, 1));
  L.push({ key: 'bg_near', p: 0.66, py: 0.45, y: 300, w: W, h: 520, depth: -60, alpha: 1 });

  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(55);
    const dark = '#0c241f', rim = '#1d4a3c';
    for (const cx of [260, 1250, 1950]) {
      for (let i = 0; i < 9; i++) P.leafShape(g, cx + R.range(-60, 60), 760 + R.range(-10, 20), R.range(120, 210), R.range(26, 44), -Math.PI / 2 + R.range(-1.1, 1.1), i % 3 ? dark : rim);
    }
    for (const cx of [700, 1600]) {
      g.strokeStyle = dark; g.lineWidth = 22;
      g.beginPath(); g.moveTo(cx - 300, -10); g.quadraticCurveTo(cx, 90, cx + 320, -20); g.stroke();
      for (let i = 0; i < 12; i++) P.leafShape(g, cx + R.range(-260, 260), R.range(10, 80), R.range(50, 100), R.range(14, 24), Math.PI / 2 + R.range(-0.9, 0.9), i % 2 ? dark : rim);
      for (let i = 0; i < 3; i++) P.vine(g, cx + R.range(-200, 200), 40, R.range(80, 180), dark, rim, i + cx);
    }
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.32, py: 1.15, y: -20, w: 2400, h: 760, depth: 900, alpha: 0.96 });

  return { layers: L, motes: { color: 'glowGold', n: 40 }, leaves: ['leafGreen', 'leafOrange'], tint: 0xffffff };
}

function ruinsBackdrop(scene) {
  const L = [];
if (!photoSky(scene, L, 'sky_dusk', { start: 420 })) {
    addTex(scene, 'bg_sky', sky([[0, '#3b2a6b'], [0.35, '#a04a7a'], [0.62, '#ff8a5c'], [0.85, '#ffc46b'], [1, '#ffe3a0']], { x: 640, y: 560, r: 700, c: '#fff1c0', disc: '#fff6da', discR: 70 }, { n: 6, c: '#ffb08a', a: 0.25 }));
    L.push({ key: 'bg_sky', fixed: true, depth: -100 });
  }
  addTex(scene, 'bg_far', bake(W, 620, (g) => {
    const hills = P.ridge(W, 330, 90, 3, [1, 2, 4, 7]);
    const gr = g.createLinearGradient(0, 220, 0, 620); gr.addColorStop(0, '#c86a7a'); gr.addColorStop(1, '#8a4a6a');
    P.fillRidge(g, hills, 620, gr);
    const R = new RNG(8);
    const far3 = islandsImage(W, 620, FAR_S, {
      seed: 15, palette: PALETTES.dusk, light: DUSKLIGHT, tint: [214, 120, 128, 0.42],
      islands: [[200, 300, 110, { towers: 2, trees: 1, fall: 0.3 }], [640, 250, 140, { towers: 3, trees: 1, arch: 0.45 }], [1080, 320, 100, { towers: 2, trees: 2, fall: -0.3 }], [1430, 240, 120, { towers: 2, trees: 1 }], [860, 120, 55, { towers: 1, trees: 0 }]],
    });
    if (far3) g.drawImage(far3, 0, 0, W, 620);
    else for (let i = 0; i < 9; i++) { const x = R.range(0, W); P.wrap(W, x, 60, (xx) => P.pillar(g, xx, 520, R.range(60, 160), R.range(20, 34), '#a8566e', '#c46a80', '#8a4660', i)); }
    const fog = g.createLinearGradient(0, 380, 0, 620); fog.addColorStop(0, rgba('#ffd0a0', 0)); fog.addColorStop(1, rgba('#ffd0a0', 0.55));
    g.fillStyle = fog; g.fillRect(0, 380, W, 240);
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.08, py: 0.04, y: 130, w: W, h: 620, depth: -90 });
  addTex(scene, 'bg_mid', bake(W, 900, (g) => {
    const R = new RNG(12);
    const mid3 = islandsImage(W, 900, MID_S, {
      seed: 19, palette: PALETTES.dusk, light: DUSKLIGHT, tint: [120, 50, 90, 0.3],
      islands: [[220, 520, 190, { towers: 3, trees: 2, fall: 0.35, arch: -0.4 }], [790, 400, 220, { towers: 4, trees: 2, fall: -0.3 }], [1300, 580, 180, { towers: 3, trees: 2, arch: 0.4 }], [1040, 200, 75, { towers: 1, trees: 1 }]],
    });
    if (mid3) g.drawImage(mid3, 0, 0, W, 900);
    else {
      for (let i = 0; i < 6; i++) {
        const x = 120 + i * 270 + R.range(-40, 40);
        P.wrap(W, x, 120, (xx) => P.pillar(g, xx, 900, R.range(300, 560), R.range(50, 80), '#6a3550', '#874766', '#4f2440', 20 + i));
      }
      g.fillStyle = '#6a3550';
      g.beginPath(); g.moveTo(560, 900); g.lineTo(560, 520); g.quadraticCurveTo(700, 380, 840, 520); g.lineTo(840, 900); g.lineTo(800, 900); g.lineTo(800, 540); g.quadraticCurveTo(700, 440, 600, 540); g.lineTo(600, 900); g.closePath(); g.fill();
    }
    for (let i = 0; i < 10; i++) { const vx = R.range(0, W); P.wrap(W, vx, 20, (xx) => P.vine(g, xx, R.range(300, 500), R.range(100, 220), '#4a2a3a', '#7a8a3a', Math.floor(xx))); }
    const fog = g.createLinearGradient(0, 620, 0, 900); fog.addColorStop(0, rgba('#ffb88a', 0)); fog.addColorStop(1, rgba('#ffb88a', 0.5));
    g.fillStyle = fog; g.fillRect(0, 620, W, 280);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.38, py: 0.2, y: -130, w: W, h: 900, depth: -70 });
  addTex(scene, 'bg_ray', bake(260, 900, (g) => P.lightRay(g, 260, 900, '#ffd8a0'), 0.5));
  L.push({ key: 'bg_ray', ray: true, p: 0.12, items: [{ x: 420, r: -0.35, a: 0.4 }, { x: 900, r: -0.3, a: 0.35 }], y: -60, depth: -75 });
  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(77);
    for (const cx of [300, 1400]) for (let i = 0; i < 8; i++) P.leafShape(g, cx + R.range(-60, 60), 770, R.range(110, 190), R.range(24, 40), -Math.PI / 2 + R.range(-1, 1), i % 2 ? '#2a1020' : '#3d1a2c');
    P.pillar(g, 2000, 800, 190, 90, '#2a1020', '#3d1a2c', '#1a0814', 9, true); // a low stump only: never hide the action
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.3, py: 1.1, y: -20, w: 2400, h: 760, depth: 900, alpha: 0.96 });
  return { layers: L, motes: { color: 'glowOrange', n: 36 }, leaves: ['leafOrange'], tint: 0xffffff };
}

function festivalBackdrop(scene) {
  const L = [];
  if (photoSky(scene, L, 'sky_night', { p: 0.02, drift: 1.2, paint: (g, w, h) => { g.fillStyle = 'rgba(30,8,74,0.3)'; g.fillRect(0, 0, w, h); } })) {
    addTex(scene, 'bg_sky', bake(1280, 720, (g) => {          // the moon and its glow, on a clear layer
      const sg = g.createRadialGradient(1000, 150, 0, 1000, 150, 300);
      sg.addColorStop(0, rgba('#d9e6ff', 0.95)); sg.addColorStop(0.14, rgba('#d9e6ff', 0.6)); sg.addColorStop(0.45, rgba('#d9e6ff', 0.16)); sg.addColorStop(1, rgba('#d9e6ff', 0));
      g.fillStyle = sg; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = '#f4f7ff'; g.beginPath(); g.arc(1000, 150, 54, 0, TAU); g.fill();
      g.fillStyle = 'rgba(170,186,226,0.4)'; for (const [dx, dy, r] of [[-18, -12, 11], [14, 8, 8], [-4, 22, 6], [22, -20, 5]]) { g.beginPath(); g.arc(1000 + dx, 150 + dy, r, 0, TAU); g.fill(); }
    }, SKY_S));
    L.push({ key: 'bg_sky', fixed: true, depth: -100 });
  } else {
    addTex(scene, 'bg_sky', sky([[0, '#0b0a2a'], [0.45, '#2a1b5e'], [0.8, '#5b2f86'], [1, '#a04a9a']], { x: 1000, y: 150, r: 300, c: '#d9e6ff', disc: '#f4f7ff', discR: 54 }, null, true));
    L.push({ key: 'bg_sky', fixed: true, depth: -100 });
  }
  addTex(scene, 'bg_far', bake(W, 620, (g) => {
    const hills = P.ridge(W, 360, 60, 41, [1, 2, 3, 6]);
    P.fillRidge(g, hills, 620, '#2a1f5a');
    const R = new RNG(4);
    const far3 = islandsImage(W, 620, FAR_S, {
      seed: 25, palette: PALETTES.night, light: NIGHTLIGHT, tint: [40, 30, 96, 0.3],
      islands: [[160, 300, 105, { towers: 3, trees: 1 }], [560, 250, 140, { towers: 4, trees: 1, fall: 0.3 }], [1010, 320, 110, { towers: 3, trees: 2 }], [1400, 260, 125, { towers: 3, trees: 1, fall: -0.3 }]],
    });
    if (far3) g.drawImage(far3, 0, 0, W, 620);
    else {
      // distant pagoda-like towers with lit windows
      for (let i = 0; i < 6; i++) {
        const x = R.range(0, W), h = R.range(100, 220), w = R.range(40, 70);
        P.wrap(W, x, 80, (xx) => {
          g.fillStyle = '#231a4e'; g.fillRect(xx - w / 2, 420 - h, w, h + 200);
          g.fillStyle = '#231a4e'; g.beginPath(); g.moveTo(xx - w * 0.9, 420 - h); g.lineTo(xx, 420 - h - w * 0.7); g.lineTo(xx + w * 0.9, 420 - h); g.fill();
          for (let k = 0; k < 6; k++) { g.fillStyle = rgba('#ffd27a', R.range(0.4, 0.9)); g.fillRect(xx - w / 2 + 8 + (k % 2) * (w - 24), 430 - h + 20 + Math.floor(k / 2) * 34, 8, 12); }
        });
      }
    }
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.08, py: 0.04, y: 120, w: W, h: 620, depth: -90 });
  addTex(scene, 'bg_mid', bake(W, 900, (g) => {
    const R = new RNG(31);
    for (let i = 0; i < 7; i++) { const x = 100 + i * 230 + R.range(-30, 30); P.wrap(W, x, 100, (xx) => P.trunk(g, xx, 900, 900, R.range(22, 34), '#1d2a5a', '#121a3a', 90 + i, { taper: 0.7 })); }
    for (let x = 0; x < W + 100; x += 100) P.wrap(W, x, 160, (xx) => P.blobCluster(g, xx, R.range(0, 80), R.range(90, 140), '#1f3366', '#2a4478', Math.floor(xx) + 9, 8));
    // strings of lanterns
    for (let k = 0; k < 4; k++) {
      const y0 = 180 + k * 60, x0 = k * 400;
      g.strokeStyle = '#120f2a'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + 200, y0 + 90, x0 + 400, y0); g.stroke();
      for (let j = 1; j < 8; j++) {
        const t = j / 8, lx = x0 + t * 400, ly = y0 + 2 * (1 - t) * t * 90;
        const col = ['#ff5a5a', '#ffd24a', '#ff8ad0', '#7ad8ff'][j % 4];
        P.softEllipse(g, lx, ly + 10, 26, 26, col, 0.45);
        g.fillStyle = col; g.beginPath(); g.ellipse(lx, ly + 10, 8, 10, 0, 0, TAU); g.fill();
      }
    }
    const fog = g.createLinearGradient(0, 640, 0, 900); fog.addColorStop(0, rgba('#8a5aff', 0)); fog.addColorStop(1, rgba('#8a5aff', 0.35));
    g.fillStyle = fog; g.fillRect(0, 640, W, 260);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.4, py: 0.2, y: -150, w: W, h: 900, depth: -70 });
  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(9);
    for (const cx of [400, 1500]) for (let i = 0; i < 8; i++) P.leafShape(g, cx + R.range(-60, 60), 770, R.range(110, 190), R.range(24, 40), -Math.PI / 2 + R.range(-1, 1), i % 2 ? '#0a0820' : '#161238');
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.3, py: 1.1, y: -20, w: 2400, h: 760, depth: 900, alpha: 0.96 });
  return { layers: L, motes: { color: 'glowPink', n: 44 }, leaves: ['petal'], tint: 0xffffff };
}

// ---------- Sky ruins: floating mossy castle islands, waterfalls, moon, airships ----------
function castle(g, x, baseY, w, h, col, hi, dark, seed) {
  const R = new RNG(seed);
  // main block
  g.fillStyle = col; g.fillRect(x - w / 2, baseY - h, w, h + 4);
  // towers
  const towers = R.int(2, 3);
  for (let i = 0; i < towers; i++) {
    const tx = x - w / 2 + (i + 0.5) * (w / towers) + R.range(-8, 8), tw = R.range(w * 0.18, w * 0.28), th = R.range(h * 0.35, h * 0.8);
    g.fillStyle = col; g.fillRect(tx - tw / 2, baseY - h - th, tw, th + 2);
    for (let k = 0; k < 3; k++) g.fillRect(tx - tw / 2 + k * (tw / 2.5), baseY - h - th - tw * 0.22, tw / 4, tw * 0.24);
    g.fillStyle = dark; g.fillRect(tx - 2, baseY - h - th * 0.7, 4, 8);
    g.fillStyle = hi; g.fillRect(tx - tw / 2, baseY - h - th, tw * 0.25, th);
  }
  for (let k = 0; k < Math.floor(w / 18); k++) { g.fillStyle = col; g.fillRect(x - w / 2 + k * 18, baseY - h - 8, 10, 9); }
  g.fillStyle = hi; g.fillRect(x - w / 2, baseY - h, w * 0.18, h);
}
function island(g, x, y, w, col, under, moss, seed, waterfall) {
  const R = new RNG(seed);
  // rocky underside (inverted cone)
  g.fillStyle = under;
  g.beginPath(); g.moveTo(x - w / 2, y);
  for (let i = 0; i <= 8; i++) { const t = i / 8; g.lineTo(x - w / 2 + t * w, y + Math.sin(t * Math.PI) * w * R.range(0.45, 0.7) + R.range(-6, 6)); }
  g.closePath(); g.fill();
  g.fillStyle = col; g.fillRect(x - w / 2, y - 10, w, 14);
  g.fillStyle = moss;
  for (let i = 0; i < Math.floor(w / 16); i++) { g.beginPath(); g.ellipse(x - w / 2 + 8 + i * 16, y - 10, 11, 6, 0, 0, TAU); g.fill(); }
  if (waterfall) {
    const wx = x + R.range(-w * 0.3, w * 0.3);
    const gr = g.createLinearGradient(0, y, 0, y + 420);
    gr.addColorStop(0, 'rgba(240,252,255,0.95)'); gr.addColorStop(1, 'rgba(240,252,255,0)');
    g.fillStyle = gr; g.fillRect(wx - 7, y - 4, 14, 420);
  }
}

function skyBackdrop(scene) {
  const L = [];
  // With the sky photograph the whole world is lit like a golden sunset (purple-pink clouds, warm
  // stone, lush green); without it, the painted blue day sky and its cooler colours are used.
  const sunset = photoSky(scene, L, 'sky_sunset', { drift: -2 });   // the low sun stays on the left, where the light comes from
  if (!sunset) addTex(scene, 'bg_sky', bake(1280, 720, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 720);
    gr.addColorStop(0, '#2f78d0'); gr.addColorStop(0.45, '#64aef0'); gr.addColorStop(0.8, '#a9d8ff'); gr.addColorStop(1, '#d8efff');
    g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    const sg = g.createRadialGradient(120, 40, 0, 120, 40, 700);
    sg.addColorStop(0, 'rgba(255,246,214,0.9)'); sg.addColorStop(0.3, 'rgba(255,240,200,0.35)'); sg.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = sg; g.fillRect(0, 0, 1280, 720);
    // moon
    const mx = 780, my = 150, mr = 112;
    const mg = g.createRadialGradient(mx - 30, my - 30, 10, mx, my, mr);
    mg.addColorStop(0, 'rgba(250,252,255,0.95)'); mg.addColorStop(0.7, 'rgba(214,226,250,0.85)'); mg.addColorStop(1, 'rgba(190,206,240,0.7)');
    g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
    const R = new RNG(12);
    for (let i = 0; i < 9; i++) { const a = R.range(0, TAU), d = R.range(0, mr * 0.75), r = R.range(6, 22); g.fillStyle = 'rgba(160,176,214,0.35)'; g.beginPath(); g.arc(mx + Math.cos(a) * d, my + Math.sin(a) * d, r, 0, TAU); g.fill(); }
    const halo = g.createRadialGradient(mx, my, mr, mx, my, mr * 1.6);
    halo.addColorStop(0, 'rgba(235,242,255,0.35)'); halo.addColorStop(1, 'rgba(235,242,255,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 1.6, 0, TAU); g.fill();
    // soft clouds
    for (let i = 0; i < 9; i++) {
      const x = R.range(0, 1280), y = R.range(120, 420), s = R.range(70, 170);
      for (let j = 0; j < 6; j++) P.softEllipse(g, x + R.range(-s, s), y + R.range(-s * 0.15, s * 0.15), s * R.range(0.5, 0.9), s * 0.32, j % 2 ? '#ffffff' : '#e6dcff', 0.5);
    }
  }, SKY_S));
  if (!sunset) L.push({ key: 'bg_sky', fixed: true, depth: -100 });
  const cloudA = sunset ? '#f0bfd6' : '#eaf4ff', cloudB = sunset ? '#ffe8da' : '#ffffff', hazeC = sunset ? '#ffc4bc' : '#d6ecff';

  addTex(scene, 'bg_far', bake(W, 640, (g) => {
    const R = new RNG(61);
    const col = '#9ebfe6', hi = '#bcd6f2', dark = '#7f9fcc', under = '#8aaad8', moss = '#a8d0b8';
    // floating islands with ruins: real 3D models when available, flat shapes otherwise
    const far3 = islandsImage(W, 640, FAR_S, {
      seed: 5, palette: sunset ? PALETTES.gold : PALETTES.day, light: sunset ? SUNSETLIGHT : DAYLIGHT, tint: sunset ? [214, 150, 206, 0.3] : [150, 186, 232, 0.3],
      islands: [[180, 335, 105, { towers: 2, trees: 1, fall: 0.3 }], [620, 290, 150, { towers: 3, trees: 2, fall: -0.4, arch: 0.5 }], [1100, 355, 95, { towers: 1, trees: 2 }],
        [1420, 310, 118, { towers: 2, trees: 1, fall: 0.2, portal: -0.2 }], [900, 170, 58, { towers: 1, trees: 1 }], [380, 150, 48, { towers: 0, trees: 2 }]],
    });
    if (far3) g.drawImage(far3, 0, 0, W, 640);
    else for (const [x, y, w, hh] of [[180, 330, 220, 120], [620, 280, 300, 170], [1100, 350, 200, 100], [1420, 300, 240, 140]]) {
      P.wrap(W, x, w, (xx) => { island(g, xx, y, w * 1.2, col, under, moss, Math.floor(xx), true); castle(g, xx, y - 6, w * 0.7, hh, col, hi, dark, Math.floor(xx) + 3); });
    }
    // airships
    for (const [x, y, s] of [[420, 170, 1], [1260, 120, 0.7]]) {
      P.wrap(W, x, 80, (xx) => {
        g.fillStyle = '#b48ad8'; g.beginPath(); g.ellipse(xx, y, 46 * s, 20 * s, 0, 0, TAU); g.fill();
        g.fillStyle = '#c9a6ea'; g.beginPath(); g.ellipse(xx - 8 * s, y - 6 * s, 30 * s, 9 * s, 0, 0, TAU); g.fill();
        g.fillStyle = '#9a6ac0'; g.beginPath(); g.moveTo(xx - 44 * s, y); g.lineTo(xx - 62 * s, y - 16 * s); g.lineTo(xx - 58 * s, y + 4 * s); g.closePath(); g.fill();
        g.fillStyle = '#7a5a8a'; g.fillRect(xx - 16 * s, y + 20 * s, 32 * s, 10 * s);
        g.strokeStyle = '#7a5a8a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(xx - 14 * s, y + 18 * s); g.lineTo(xx - 10 * s, y + 21 * s); g.moveTo(xx + 14 * s, y + 18 * s); g.lineTo(xx + 10 * s, y + 21 * s); g.stroke();
      });
    }
    // cloud sea
    for (let x = 0; x < W + 80; x += 70) P.wrap(W, x, 110, (xx) => P.blobCluster(g, xx, 560 + R.range(-20, 20), R.range(60, 95), cloudA, cloudB, Math.floor(xx) + 7, 7));
    g.fillStyle = cloudA; g.fillRect(0, 590, W, 60);
    const haze = g.createLinearGradient(0, 260, 0, 600); haze.addColorStop(0, rgba(hazeC, 0)); haze.addColorStop(1, rgba(hazeC, 0.34));
    g.fillStyle = haze; g.fillRect(0, 200, W, 400);
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.06, py: 0.03, y: 60, w: W, h: 640, depth: -90 });

  addTex(scene, 'bg_ray', bake(260, 900, (g) => P.lightRay(g, 260, 900, sunset ? '#ffdc9c' : '#fff6d8'), 0.5));
  L.push({ key: 'bg_ray', ray: true, p: 0.1, items: [{ x: 180, r: -0.45, a: 0.35 }, { x: 520, r: -0.42, a: 0.28 }, { x: 900, r: -0.48, a: 0.22 }], y: -160, depth: -85 });

  addTex(scene, 'bg_mid', bake(W, 940, (g) => {
    const R = new RNG(71);
    const col = '#7f97b5', hi = '#a3b8d0', dark = '#61789a', moss = '#7fb06a', mossHi = '#9ccf7a';
    const mid3 = islandsImage(W, 940, MID_S, {
      seed: 9, palette: sunset ? PALETTES.gold : PALETTES.day, light: sunset ? SUNSETLIGHT : DAYLIGHT, tint: sunset ? [236, 160, 190, 0.08] : [160, 196, 236, 0.08],
      islands: [[230, 590, 185, { towers: 3, trees: 3, fall: 0.35, arch: -0.45 }], [770, 450, 225, { towers: 4, trees: 3, fall: -0.3, portal: 0.42 }], [1290, 640, 175, { towers: 2, trees: 4, fall: 0.4, arch: 0.4 }],
        [1030, 240, 78, { towers: 1, trees: 1 }], [470, 250, 68, { towers: 1, trees: 2, fall: 0.2 }]],
    });
    if (mid3) g.drawImage(mid3, 0, 0, W, 940);
    else {
      // tall ruined towers rising from the clouds
      const towers = [[150, 520, 120], [520, 380, 150], [900, 600, 110], [1300, 450, 140]];
      for (const [x, h, w] of towers) {
        P.wrap(W, x, w, (xx) => {
          g.fillStyle = col; g.fillRect(xx - w / 2, 940 - h - 300, w, h + 300);
          for (let k = 0; k < 4; k++) g.fillRect(xx - w / 2 + k * (w / 3.4), 940 - h - 330, w / 6, 32);
          g.fillStyle = hi; g.fillRect(xx - w / 2, 940 - h - 300, w * 0.2, h + 300);
          g.fillStyle = dark; g.fillRect(xx + w / 2 - w * 0.18, 940 - h - 300, w * 0.18, h + 300);
          // block lines
          g.strokeStyle = rgba(dark, 0.6); g.lineWidth = 2;
          for (let y = 940 - h - 300 + 40; y < 940; y += 40) { g.beginPath(); g.moveTo(xx - w / 2, y); g.lineTo(xx + w / 2, y); g.stroke(); }
          // arched window
          g.fillStyle = '#4c5f80'; g.beginPath(); g.moveTo(xx - 14, 940 - h - 160); g.lineTo(xx - 14, 940 - h - 200); g.quadraticCurveTo(xx, 940 - h - 222, xx + 14, 940 - h - 200); g.lineTo(xx + 14, 940 - h - 160); g.fill();
          // moss caps + drapes
          for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? moss : mossHi; g.beginPath(); g.ellipse(xx - w / 2 + k * (w / 5), 940 - h - 300, 18, 9, 0, 0, TAU); g.fill(); }
          for (let k = 0; k < 4; k++) P.vine(g, xx - w / 2 + R.range(6, w - 6), 940 - h - 296, R.range(60, 200), '#5e9a4a', '#7fc05a', Math.floor(xx) + k);
        });
      }
      // rope bridge between two towers
      const bx0 = 520 + 75, bx1 = 900 - 55, by = 940 - 380 - 140;
      g.strokeStyle = '#6a4a2a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(bx0, by); g.quadraticCurveTo((bx0 + bx1) / 2, by + 60, bx1, by + 10); g.stroke();
      g.beginPath(); g.moveTo(bx0, by - 26); g.quadraticCurveTo((bx0 + bx1) / 2, by + 30, bx1, by - 16); g.stroke();
      for (let i = 0; i <= 18; i++) { const t = i / 18, x = bx0 + (bx1 - bx0) * t, y = by + 2 * (1 - t) * t * 60 + t * 10; g.fillStyle = '#8a6438'; g.fillRect(x - 4, y - 3, 8, 6); }
      // waterfalls from tower tops
      for (const [x, h] of [[520, 380], [1300, 450]]) P.wrap(W, x, 40, (xx) => {
        const wg = g.createLinearGradient(0, 940 - h - 290, 0, 940); wg.addColorStop(0, 'rgba(235,250,255,0.9)'); wg.addColorStop(1, 'rgba(235,250,255,0.15)');
        g.fillStyle = wg; g.fillRect(xx + 30, 940 - h - 290, 18, h + 290);
      });
    }
    // cloud bank at the bottom
    for (let x = 0; x < W + 80; x += 60) P.wrap(W, x, 110, (xx) => P.blobCluster(g, xx, 880 + R.range(-25, 15), R.range(60, 90), sunset ? '#f6cfdc' : '#f4f9ff', sunset ? '#fff0e4' : '#ffffff', Math.floor(xx) + 3, 7));
    g.fillStyle = sunset ? '#f6cfdc' : '#f4f9ff'; g.fillRect(0, 900, W, 40);
    const haze = g.createLinearGradient(0, 600, 0, 940); haze.addColorStop(0, rgba(sunset ? '#ffd0c4' : '#e8f4ff', 0)); haze.addColorStop(1, rgba(sunset ? '#ffd0c4' : '#e8f4ff', 0.3));
    g.fillStyle = haze; g.fillRect(0, 500, W, 440);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.3, py: 0.16, y: -170, w: W, h: 940, depth: -70 });

  addTex(scene, 'bg_near', bake(W, 420, (g) => {
    const R = new RNG(83);
    for (let x = 0; x < W + 100; x += 80) P.wrap(W, x, 130, (xx) => P.blobCluster(g, xx, 300 + R.range(-30, 30), R.range(70, 110), sunset ? '#fbdbe4' : '#ffffff', sunset ? '#fff4ea' : '#ffffff', Math.floor(xx) + 11, 8));
    g.fillStyle = sunset ? '#fbdbe4' : '#ffffff'; g.fillRect(0, 330, W, 90);
    // a few distant mossy stumps poking out of the clouds
    for (let i = 0; i < 4; i++) { const x = R.range(0, W); P.wrap(W, x, 60, (xx) => { P.pillar(g, xx, 300, R.range(90, 160), R.range(40, 60), '#8796ac', '#a6b4c6', '#6a7a92', i + 40); g.fillStyle = '#86c05a'; g.beginPath(); g.ellipse(xx, 300 - 150, 34, 10, 0, 0, TAU); g.fill(); }); }
  }, CLOUD_S));
  L.push({ key: 'bg_near', p: 0.55, py: 0.4, y: 470, w: W, h: 420, depth: -60, alpha: 0.92 });

  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(91);
    for (const cx of [120, 1150, 1900]) {
      for (let i = 0; i < 9; i++) {
        const col = i % 3 === 0 ? '#2f7a32' : i % 3 === 1 ? '#3f9a3a' : '#5cbf45';
        P.leafShape(g, cx + R.range(-70, 70), 790 + R.range(-10, 20), R.range(130, 220), R.range(30, 48), -Math.PI / 2 + R.range(-1.15, 1.15), col, '#1f5a24');
      }
    }
    for (const cx of [620, 2200]) {
      g.strokeStyle = '#2b4a22'; g.lineWidth = 18;
      g.beginPath(); g.moveTo(cx - 280, -10); g.quadraticCurveTo(cx, 70, cx + 300, -20); g.stroke();
      for (let i = 0; i < 12; i++) P.leafShape(g, cx + R.range(-240, 240), R.range(6, 70), R.range(50, 95), R.range(14, 24), Math.PI / 2 + R.range(-0.9, 0.9), i % 2 ? '#2f6a2a' : '#4a8f3a', '#1f4a1a');
      for (let i = 0; i < 3; i++) P.vine(g, cx + R.range(-200, 200), 40, R.range(80, 170), '#2f6a2a', '#5aa83f', i + cx);
    }
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.32, py: 1.15, y: -20, w: 2400, h: 760, depth: 900, alpha: 1 });

  return { layers: L, motes: { color: 'glowGold', n: 34 }, leaves: ['leafGreen'], tint: 0xffffff };
}

// ---------- Sunken Coast: under a turquoise tide ----------
function coastBackdrop(scene) {
  const L = [];
  addTex(scene, 'bg_sky', bake(1280, 720, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 720);
    gr.addColorStop(0, '#8ff0ea'); gr.addColorStop(0.18, '#3fc4d8'); gr.addColorStop(0.55, '#1c7fae'); gr.addColorStop(1, '#0c3566');
    g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    // bright rippled surface light at the top
    const R = new RNG(5);
    for (let i = 0; i < 26; i++) P.softEllipse(g, R.range(0, 1280), R.range(-10, 70), R.range(60, 200), R.range(10, 26), '#f4fffb', R.range(0.18, 0.4));
    for (let i = 0; i < 14; i++) P.softEllipse(g, R.range(0, 1280), R.range(200, 640), R.range(120, 300), R.range(50, 110), i % 2 ? '#2a9ac4' : '#145c8c', 0.22);
  }, SKY_S));
  L.push({ key: 'bg_sky', fixed: true, depth: -100 });

  addTex(scene, 'bg_far', bake(W, 640, (g) => {
    const far3 = islandsImage(W, 640, FAR_S, {
      seed: 35, palette: PALETTES.sea, light: SEALIGHT, tint: [24, 110, 160, 0.56],
      islands: [[200, 330, 120, { towers: 3, trees: 1 }], [640, 380, 150, { towers: 4, trees: 2, arch: 0.4 }], [1090, 300, 110, { towers: 2, trees: 2 }], [1420, 400, 130, { towers: 3, trees: 1 }]],
    });
    if (far3) g.drawImage(far3, 0, 0, W, 640);
    const hills = P.ridge(W, 520, 50, 9, [1, 2, 5]);
    P.fillRidge(g, hills, 640, 'rgba(14,74,110,0.85)');
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.06, py: 0.05, y: 90, w: W, h: 640, depth: -90 });

  addTex(scene, 'bg_ray', bake(260, 900, (g) => P.lightRay(g, 260, 900, '#d8fff6'), 0.5));
  L.push({ key: 'bg_ray', ray: true, p: 0.12, items: [{ x: 140, r: -0.22, a: 0.34 }, { x: 430, r: -0.12, a: 0.26 }, { x: 760, r: -0.2, a: 0.3 }, { x: 1080, r: -0.1, a: 0.22 }, { x: 1400, r: -0.24, a: 0.28 }], y: -200, depth: -85 });

  addTex(scene, 'bg_mid', bake(W, 940, (g) => {
    const mid3 = islandsImage(W, 940, MID_S, {
      seed: 39, palette: PALETTES.sea, light: SEALIGHT, tint: [20, 96, 140, 0.34],
      islands: [[260, 600, 190, { towers: 4, trees: 3, arch: -0.4 }], [820, 500, 220, { towers: 4, trees: 3 }], [1320, 660, 180, { towers: 3, trees: 3, arch: 0.4 }]],
    });
    if (mid3) g.drawImage(mid3, 0, 0, W, 940);
    const R = new RNG(7);
    // tall kelp strands swaying up from below
    for (let i = 0; i < 26; i++) { const x = R.range(0, W), h = R.range(180, 520); P.wrap(W, x, 40, (xx) => { g.strokeStyle = i % 2 ? 'rgba(20,110,110,0.75)' : 'rgba(30,140,120,0.7)'; g.lineWidth = R.range(6, 12); g.lineCap = 'round'; g.beginPath(); g.moveTo(xx, 940); g.bezierCurveTo(xx + 40, 940 - h * 0.35, xx - 40, 940 - h * 0.7, xx + R.range(-20, 20), 940 - h); g.stroke(); }); }
    const fog = g.createLinearGradient(0, 560, 0, 940); fog.addColorStop(0, rgba('#0f4a78', 0)); fog.addColorStop(1, rgba('#0f4a78', 0.6));
    g.fillStyle = fog; g.fillRect(0, 560, W, 380);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.3, py: 0.16, y: -150, w: W, h: 940, depth: -70 });

  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(11);
    for (const cx of [260, 1250, 2050]) for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#0b3a4e' : '#0f4a5a'; g.lineWidth = R.range(14, 26); g.lineCap = 'round'; const x = cx + R.range(-90, 90), h = R.range(160, 330); g.beginPath(); g.moveTo(x, 780); g.bezierCurveTo(x + 50, 780 - h * 0.4, x - 50, 780 - h * 0.75, x + R.range(-30, 30), 780 - h); g.stroke(); }
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.3, py: 1.1, y: -20, w: 2400, h: 760, depth: 900, alpha: 0.95 });
  return { layers: L, motes: { color: 'glowCyan', n: 40 }, leaves: ['ring'], tint: 0xffffff };
}

// ---------- The Bone Vaults: a vast dark cavern hall, lit by cold shafts and glowing crystals ----------
function cryptBackdrop(scene) {
  const L = [];
  addTex(scene, 'bg_sky', bake(1280, 720, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 720);
    gr.addColorStop(0, '#07060f'); gr.addColorStop(0.45, '#161230'); gr.addColorStop(0.8, '#2a1c52'); gr.addColorStop(1, '#3a2466');
    g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    const R = new RNG(3);
    for (let i = 0; i < 16; i++) P.softEllipse(g, R.range(0, 1280), R.range(260, 700), R.range(120, 320), R.range(50, 120), i % 2 ? '#3a2a7a' : '#1f6a7a', 0.16);
  }, SKY_S));
  L.push({ key: 'bg_sky', fixed: true, depth: -100 });

  addTex(scene, 'bg_far', bake(W, 640, (g) => {
    const R = new RNG(21);
    // colossal columns and arches fading into the dark
    for (let i = 0; i < 7; i++) {
      const x = 110 + i * 232 + R.range(-30, 30), w = R.range(46, 78);
      P.wrap(W, x, 140, (xx) => {
        const cg = g.createLinearGradient(xx - w / 2, 0, xx + w / 2, 0); cg.addColorStop(0, '#2c2756'); cg.addColorStop(0.5, '#3d3878'); cg.addColorStop(1, '#1c1838');
        g.fillStyle = cg; g.fillRect(xx - w / 2, 0, w, 640);
        g.fillStyle = '#231f48'; g.fillRect(xx - w / 2 - 10, 96, w + 20, 16); g.fillRect(xx - w / 2 - 14, 80, w + 28, 16);
        g.strokeStyle = 'rgba(12,10,30,0.5)'; g.lineWidth = 2; for (let y = 140; y < 640; y += 46) { g.beginPath(); g.moveTo(xx - w / 2, y); g.lineTo(xx + w / 2, y); g.stroke(); }
      });
      P.wrap(W, x + 116, 140, (xx) => { g.strokeStyle = '#2a2554'; g.lineWidth = 22; g.beginPath(); g.arc(xx, 150, 96, Math.PI, 0); g.stroke(); });
    }
    // glowing crystals on the far floor
    for (let i = 0; i < 16; i++) {
      const x = R.range(0, W), y = R.range(470, 600), s = R.range(14, 34), col = ['#5fe8ff', '#c08aff', '#7affd0'][i % 3];
      P.wrap(W, x, 60, (xx) => { P.softEllipse(g, xx, y - s * 0.5, s * 2.6, s * 2.2, col, 0.32); g.fillStyle = col; g.beginPath(); g.moveTo(xx, y - s * 1.6); g.lineTo(xx + s * 0.42, y); g.lineTo(xx - s * 0.42, y); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(xx, y - s * 1.6); g.lineTo(xx + s * 0.12, y); g.lineTo(xx - s * 0.1, y); g.closePath(); g.fill(); });
    }
    const fog = g.createLinearGradient(0, 380, 0, 640); fog.addColorStop(0, rgba('#2a8a9a', 0)); fog.addColorStop(1, rgba('#2a8a9a', 0.42));
    g.fillStyle = fog; g.fillRect(0, 380, W, 260);
  }, FAR_S));
  L.push({ key: 'bg_far', p: 0.07, py: 0.04, y: 60, w: W, h: 640, depth: -90 });

  addTex(scene, 'bg_ray', bake(260, 900, (g) => P.lightRay(g, 260, 900, '#a8c8ff'), 0.5));
  L.push({ key: 'bg_ray', ray: true, p: 0.12, items: [{ x: 200, r: -0.16, a: 0.3 }, { x: 640, r: -0.1, a: 0.24 }, { x: 1040, r: -0.2, a: 0.28 }], y: -220, depth: -85 });

  addTex(scene, 'bg_mid', bake(W, 940, (g) => {
    const R = new RNG(33);
    // nearer broken columns, hanging chains and bone piles
    for (let i = 0; i < 6; i++) {
      const x = 130 + i * 270 + R.range(-40, 40), w = R.range(70, 104), top = R.range(120, 420);
      P.wrap(W, x, 150, (xx) => {
        const cg = g.createLinearGradient(xx - w / 2, 0, xx + w / 2, 0); cg.addColorStop(0, '#201a44'); cg.addColorStop(0.45, '#2e2862'); cg.addColorStop(1, '#120e2a');
        g.fillStyle = cg; g.beginPath(); g.moveTo(xx - w / 2, 940); g.lineTo(xx - w / 2, top + 30); g.lineTo(xx - w * 0.2, top); g.lineTo(xx + w * 0.1, top + 22); g.lineTo(xx + w / 2, top + 8); g.lineTo(xx + w / 2, 940); g.closePath(); g.fill();
        g.fillStyle = 'rgba(90,220,210,0.5)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(xx - w / 2 + R.range(8, w - 8), top + R.range(26, 60), R.range(8, 18), 5, 0, 0, TAU); g.fill(); }
      });
    }
    g.strokeStyle = '#0e0a22'; g.lineWidth = 5;
    for (let i = 0; i < 9; i++) { const x = R.range(0, W), len = R.range(120, 380); P.wrap(W, x, 20, (xx) => { g.setLineDash([10, 7]); g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx + R.range(-10, 10), len); g.stroke(); g.setLineDash([]); }); }
    const fog = g.createLinearGradient(0, 600, 0, 940); fog.addColorStop(0, rgba('#3a2a8a', 0)); fog.addColorStop(1, rgba('#3a2a8a', 0.5));
    g.fillStyle = fog; g.fillRect(0, 600, W, 340);
  }, MID_S));
  L.push({ key: 'bg_mid', p: 0.32, py: 0.18, y: -150, w: W, h: 940, depth: -70 });

  addTex(scene, 'bg_fg', bake(2400, 760, (g) => {
    const R = new RNG(41);
    g.strokeStyle = '#07050f'; g.lineWidth = 9;
    for (const cx of [380, 1300, 2100]) for (let i = 0; i < 3; i++) { g.setLineDash([14, 9]); g.beginPath(); g.moveTo(cx + i * 46, -10); g.lineTo(cx + i * 46 + R.range(-14, 14), R.range(120, 260)); g.stroke(); g.setLineDash([]); }
    for (const cx of [820, 1820]) { g.fillStyle = '#07050f'; g.beginPath(); g.moveTo(cx - 150, 780); g.lineTo(cx - 90, 660); g.lineTo(cx - 20, 700); g.lineTo(cx + 40, 640); g.lineTo(cx + 150, 780); g.closePath(); g.fill(); }
  }, 0.6));
  L.push({ key: 'bg_fg', p: 1.3, py: 1.1, y: -20, w: 2400, h: 760, depth: 900, alpha: 0.95 });
  return { layers: L, motes: { color: 'glowCyan', n: 36 }, leaves: ['petal'], tint: 0xffffff };
}
