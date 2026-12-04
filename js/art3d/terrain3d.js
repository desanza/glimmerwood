// 3D-rendered terrain. The tile grid becomes carved stone and earth blocks with thick mossy
// tops, grass, leaves and vines, lit by a sun and rendered once per chunk into the textures
// the game already scrolls ("pre-rendered 3D"). The blocks are sheared a little so their top
// faces show, as if the camera looked slightly down; the collision grid stays exact.
import { THREE, getRenderer, getEnv, renderScene } from './r3.js';
import { T, GROUND, STONE, LOG, PLANK, THORN, Level } from '../game/level.js';
import { hash2 } from '../engine/util.js';
import { photo, photoCount, loadScenery } from '../art/photos.js';
import { prewarmScenery } from './scenery3d.js';
import { GLTFLoader } from '../../lib/three-addons/GLTFLoader.js';

// ---- model props from free packs (KayKit, CC0): one file, loaded once ----
let PROPS = null, propsLoading = null;
export function loadProps() {
  if (propsLoading) return propsLoading;
  if (/[?&](art2d|noprops)/.test(location.search) || !getRenderer()) return (propsLoading = Promise.resolve(false));
  propsLoading = new Promise((resolve) => {
    new GLTFLoader().load(new URL('../../assets/models/props.glb', import.meta.url).href, (gltf) => {
      const reg = {};
      for (const k of [...gltf.scene.children]) {
        k.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.shared = true; } });
        k.position.set(0, 0, 0);
        reg[k.name] = k;
      }
      PROPS = reg; resolve(true);
    }, undefined, () => resolve(false));
  });
  return propsLoading;
}
const H = Math.PI / 2;
// [name, px per model unit, free tiles needed above, weight, options]
const KIT = {
  crypt: { rate: 0.82, list: [
    ['post_lantern', 32, 3, 5, { yaw: H, flip: true, light: [38, 80, 'glowOrange', 1.0] }], ['lantern_standing', 36, 1, 2, { light: [0, 16, 'glowOrange', 0.6] }],
    ['skull_candle', 30, 1, 3, { light: [2, 30, 'glowOrange', 0.5] }], ['candle_triple', 36, 1, 2, { light: [2, 26, 'glowOrange', 0.45] }],
    ['barrel_large', 29, 2, 3, {}], ['barrel_small_stack', 29, 2, 2, {}], ['crates_stacked', 27, 2, 2, { spin: 0.5 }], ['chest_gold', 29, 1, 1, { light: [0, 22, 'glowGold', 0.5] }], ['coin_stack_large', 24, 1, 1, {}],
    ['gravestone', 32, 2, 4, { spin: 0.3 }], ['grave_A', 30, 2, 3, {}], ['coffin_decorated', 27, 1, 2, { yaw: H }], ['ribcage', 34, 1, 2, { dy: 0.39, spin: 1 }], ['post_skull', 32, 3, 2, { yaw: H, flip: true }],
    ['tree_dead_large', 30, 4, 2, { flip: true }], ['tree_dead_medium', 30, 3, 2, { flip: true }], ['pillar_decorated', 30, 3, 3, {}], ['arch_gate', 30, 4, 1.5, { wide: 1 }], ['crypt', 24, 5, 1, { wide: 2 }], ['rubble_large', 13, 2, 1, { wide: 1 }],
  ] },
  sky: { rate: 0.5, list: [
    ['tree_single_A', 150, 4, 4, { dy: 0.08, spin: 3 }], ['tree_single_B', 150, 4, 3, { dy: 0.08, spin: 3 }], ['trees_A_medium', 100, 3, 2, { wide: 1, spin: 3 }], ['rock_single_C', 190, 1, 2, { spin: 3 }], ['rock_single_E', 190, 1, 2, { spin: 3 }],
    ['building_destroyed', 110, 3, 0.8, { wide: 2 }], ['barrel_large', 27, 2, 0.7, {}], ['crates_stacked', 25, 2, 0.7, { spin: 0.5 }], ['tent', 150, 2, 0.5, { wide: 1 }], ['wheelbarrow', 230, 1, 0.5, { yaw: H }],
  ] },
  ruins: { rate: 0.5, list: [
    ['tree_dead_large', 30, 4, 2, { flip: true }], ['tree_dead_medium', 30, 3, 2, { flip: true }], ['rock_single_C', 190, 1, 2, { spin: 3 }], ['rock_single_E', 190, 1, 2, { spin: 3 }], ['building_destroyed', 110, 3, 1.5, { wide: 2 }],
    ['barrel_large', 27, 2, 1, {}], ['barrel_small_stack', 27, 2, 1, {}], ['crates_stacked', 25, 2, 1, { spin: 0.5 }], ['arch_gate', 30, 4, 1, { wide: 1 }], ['gravestone', 32, 2, 1, { spin: 0.3 }],
    ['post_lantern', 32, 3, 1.5, { yaw: H, flip: true, light: [38, 80, 'glowOrange', 0.9] }], ['rubble_large', 13, 2, 1, { wide: 1 }], ['tree_single_A', 150, 4, 1.5, { dy: 0.08, spin: 3 }], ['pillar_decorated', 30, 3, 1, {}],
  ] },
  festival: { rate: 0.45, list: [
    ['post_lantern', 32, 3, 4, { yaw: H, flip: true, light: [38, 80, 'glowOrange', 1.0] }], ['lantern_standing', 36, 1, 2, { light: [0, 16, 'glowOrange', 0.6] }], ['tree_single_A', 150, 4, 3, { dy: 0.08, spin: 3 }], ['tree_single_B', 150, 4, 2, { dy: 0.08, spin: 3 }],
    ['trees_A_medium', 100, 3, 1.5, { wide: 1, spin: 3 }], ['rock_single_C', 190, 1, 2, { spin: 3 }], ['rock_single_E', 190, 1, 1.5, { spin: 3 }], ['barrel_large', 27, 2, 1, {}], ['tent', 150, 2, 0.7, { wide: 1 }],
  ] },
  coast: { rate: 0.42, list: [
    ['rock_single_C', 190, 1, 3, { spin: 3 }], ['rock_single_E', 190, 1, 3, { spin: 3 }], ['chest_gold', 29, 1, 1.5, { light: [0, 22, 'glowGold', 0.6] }], ['coin_stack_large', 24, 1, 1, {}], ['barrel_large', 27, 2, 1.5, { spin: 0.4 }],
    ['barrel_small_stack', 27, 2, 1, {}], ['ribcage', 34, 1, 1, { dy: 0.39, spin: 1 }], ['rubble_large', 13, 2, 1, { wide: 1 }], ['pillar_decorated', 30, 3, 1, {}], ['coffin_decorated', 27, 1, 0.6, { yaw: H }],
  ] },
};
for (const k in KIT) KIT[k].total = KIT[k].list.reduce((a, c) => a + c[3], 0);

const CHUNK_TILES = 16, M = 48, D = 58, K = 0.27, TAU = Math.PI * 2;
const SHADOWS = !/[?&]noshadow/.test(location.search);

const LOOKS = {
  sky: { stone: [216, 192, 160], earth: [158, 130, 110], deep: [74, 52, 86], moss: [96, 194, 54], mossHi: [226, 246, 132], grass: [0x9be04e, 0x5fb23a, 0xd9f07a], flowers: [0xffffff, 0xff8fc0, 0xffd84a, 0xa7e8ff], key: 0xffdfae, keyI: 2.6, sky: 0xd2c2ff, ground: 0x7c5e8c, hemiI: 0.95, vine: 0x3f8f34, bark: 0xe0c4a0, canopy: [0x4fae3e, 0x6cc64a, 0x9ad95a], caps: [0xff5a4a, 0xff9a3c, 0xff5c9a], props: { tree: 0.9, pillar: 0.88, plant: 0.8, shroom: 0.93 } },
  ruins: { stone: [214, 168, 132], earth: [168, 118, 90], deep: [84, 44, 58], moss: [182, 200, 78], mossHi: [246, 230, 130], grass: [0xe0d868, 0xa6b843, 0xf6e88a], flowers: [0xfff1d6, 0xff7a5a, 0xffe08a], key: 0xffd4a0, keyI: 2.5, sky: 0xffc9a0, ground: 0x6a4040, hemiI: 0.9, vine: 0x7f8f34, bark: 0xd0a080, canopy: [0xd9982e, 0xeeb840, 0xc87a2e], caps: [0xff8a4a, 0xffc44a], props: { tree: 0.93, pillar: 0.8, plant: 0.84, shroom: 0.97 } },
  festival: { stone: [112, 108, 178], earth: [84, 66, 140], deep: [34, 24, 66], moss: [56, 186, 158], mossHi: [150, 246, 214], grass: [0x62d8b4, 0x2f9e8a, 0xa8ffe0], flowers: [0xffd84a, 0x9be7ff, 0xff8fc0], key: 0xc2d2ff, keyI: 2.1, sky: 0x9a8ae8, ground: 0x2c2258, hemiI: 1.05, vine: 0x2a8a78, bark: 0x8a78c8, canopy: [0x2f7f9a, 0x38a0a8, 0x4fc4b4], caps: [0x7ad8ff, 0xff7ad0, 0xc08aff], capGlow: 0x5a3aa0, props: { tree: 0.9, pillar: 0.95, plant: 0.82, shroom: 0.86, lamp: 0.9 } },
};
LOOKS.coast = { stone: [150, 196, 190], earth: [196, 176, 138], deep: [28, 74, 96], moss: [62, 176, 146], mossHi: [176, 244, 206], grass: [0x3fb890, 0x2f8f7c, 0x86e6b8], flowers: [0xff7aa8, 0xffb04a, 0xfff0a0, 0xc08aff], key: 0xc8f6ff, keyI: 2.3, sky: 0x86dcea, ground: 0x1c5062, hemiI: 1.05, vine: 0x2f8a5a, bark: 0xffb0a0, canopy: [0xff6f9c, 0xffa04a, 0xffd06a], caps: [0xff7ad0, 0x7ad8ff, 0xffc04a], capGlow: 0x402a60, props: { tree: 0.86, pillar: 0.8, plant: 0.72, shroom: 0.9 } };
LOOKS.crypt = { stone: [104, 108, 142], earth: [84, 74, 104], deep: [18, 14, 34], moss: [44, 150, 142], mossHi: [130, 244, 226], grass: [0x4fe0c8, 0x2a8f8c, 0x9af4e0], flowers: [0x7ad8ff, 0xc08aff, 0x8ff0d0], key: 0xaebcff, keyI: 1.9, sky: 0x6a64b0, ground: 0x1c1630, hemiI: 0.8, vine: 0x2a7a78, bark: 0x6a5a8a, canopy: [0x2a5a7a, 0x2f7a8a, 0x3f9aa0], caps: [0x7ad8ff, 0xc08aff, 0xff7ad0], capGlow: 0x4a2a90, props: { tree: 2, pillar: 0.62, plant: 0.93, shroom: 0.8, lamp: 0.78 } };
LOOKS.forest = LOOKS.sky;
LOOKS.festival.cool = LOOKS.crypt.cool = LOOKS.coast.cool = true;

const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// ---- surfaces: colour + bump canvases; 384 px of texture = 192 px of world (4 tiles) ----
const cache = {};
function surfaces(name) {
  if (cache[name] && cache[name].photos === photoCount()) return cache[name];
  const L = LOOKS[name] || LOOKS.sky, S = 384, B = 96;      // B = one 48 px tile row in texture px
  const blocks = [];                                         // staggered masonry that tiles every 4 rows
  for (let r = 0; r < 4; r++) {
    const off = [0, 96, 48, 144][r], widths = r % 2 ? [192, 96, 96] : [96, 192, 96];
    let x = off; for (const w of widths) { blocks.push([x % S, r * B, w, B]); x += w; }
  }
  const drawStone = (g, bump) => {
    const R = rng(11);
    g.fillStyle = bump ? '#2a2a2a' : rgb(L.deep, 0.75); g.fillRect(0, 0, S, S);
    for (const [bx, by, bw, bh] of blocks) for (const wrap of [0, -S]) {
      const x = bx + wrap + 3, y = by + 3, w = bw - 6, h = bh - 6, k = 0.86 + R() * 0.24;
      if (bump) {
        const v = Math.round(150 + R() * 60); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 6, y + 6, w - 12, h - 12);   // pillowed middle
      } else {
        const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, rgb(L.stone, k * 1.08)); gr.addColorStop(1, rgb(L.stone, k * 0.84));
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x, y, w, 4); g.fillRect(x, y, 4, h);       // lit edges
        g.fillStyle = 'rgba(20,10,30,0.28)'; g.fillRect(x, y + h - 5, w, 5); g.fillRect(x + w - 4, y, 4, h); // shaded edges
      }
    }
    // weathering: blotches, pits, cracks
    for (let i = 0; i < 420; i++) {
      const x = R() * S, y = R() * S, r = 2 + R() * 16, v = R();
      g.fillStyle = bump ? `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${0.05 + R() * 0.1})` : `rgba(${v > 0.5 ? '255,250,235' : '40,30,50'},${0.04 + R() * 0.07})`;
      g.beginPath(); g.ellipse(x, y, r, r * (0.4 + R() * 0.6), R() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 16; i++) {
      g.strokeStyle = bump ? 'rgba(0,0,0,0.9)' : 'rgba(30,22,40,0.55)'; g.lineWidth = 1.2 + R() * 2; g.lineCap = 'round';
      let x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 44; y += R() * 30; g.lineTo(x, y); } g.stroke();
    }
    if (!bump) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${L.moss[0]},${L.moss[1]},${L.moss[2]},${0.1 + R() * 0.22})`; g.beginPath(); g.ellipse(R() * S, R() * S, 8 + R() * 30, 5 + R() * 14, R() * 3, 0, TAU); g.fill(); }
  };
  const drawEarth = (g, bump) => {      // layered cliff rock with a few boulders (512 px = 384 px of world)
    const R = rng(23), E = 512;
    g.fillStyle = bump ? '#707070' : rgb(L.earth, 0.86); g.fillRect(0, 0, E, E);
    for (let i = 0; i < 9; i++) {         // broad strata bands
      const y = (i / 9) * E + R() * 20, hgt = 18 + R() * 40, lite = R() > 0.5;
      g.fillStyle = bump ? `rgba(${lite ? '255,255,255' : '0,0,0'},0.16)` : (lite ? `rgba(255,236,200,${0.07 + R() * 0.08})` : `rgba(${L.deep[0]},${L.deep[1]},${L.deep[2]},${0.12 + R() * 0.14})`);
      for (const wy of [0, -E]) { g.beginPath(); g.moveTo(0, y + wy); g.bezierCurveTo(E * 0.3, y + wy - 14, E * 0.7, y + wy + 16, E, y + wy); g.lineTo(E, y + wy + hgt); g.bezierCurveTo(E * 0.7, y + wy + hgt + 12, E * 0.3, y + wy + hgt - 12, 0, y + wy + hgt); g.fill(); }
    }
    for (let i = 0; i < 36; i++) {        // thin cracks along the layers
      const y = R() * E; g.strokeStyle = bump ? `rgba(0,0,0,${0.3 + R() * 0.4})` : `rgba(${L.deep[0]},${L.deep[1]},${L.deep[2]},${0.2 + R() * 0.3})`; g.lineWidth = 1 + R() * 2.5;
      for (const wy of [0, -E, E]) { g.beginPath(); g.moveTo(-10, y + wy); g.bezierCurveTo(E * 0.3, y + wy + (R() - 0.5) * 24, E * 0.7, y + wy + (R() - 0.5) * 24, E + 10, y + wy); g.stroke(); }
    }
    for (let i = 0; i < 11; i++) {        // boulders
      const x = R() * E, y = R() * E, rx = 20 + R() * 34, ry = rx * (0.55 + R() * 0.25), rot = (R() - 0.5) * 0.6, k = 0.92 + R() * 0.2;
      for (const [wx, wy] of [[0, 0], [E, 0], [-E, 0], [0, E], [0, -E]]) {
        g.save(); g.translate(x + wx, y + wy); g.rotate(rot);
        if (bump) { const gr = g.createRadialGradient(-rx * 0.25, -ry * 0.35, 1, 0, 0, rx * 1.1); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.8, '#9a9a9a'); gr.addColorStop(1, '#3a3a3a'); g.fillStyle = gr; }
        else { const mixc = [(L.stone[0] + L.earth[0] * 2) / 3, (L.stone[1] + L.earth[1] * 2) / 3, (L.stone[2] + L.earth[2] * 2) / 3]; const gr = g.createLinearGradient(0, -ry, 0, ry); gr.addColorStop(0, rgb(mixc, k * 1.02)); gr.addColorStop(1, rgb(mixc, k * 0.66)); g.fillStyle = gr; }
        g.beginPath();
        for (let a = 0; a < 9; a++) { const an = (a / 9) * TAU, rr = 0.8 + ((a * 37 + i * 11) % 10) / 28; g.lineTo(Math.cos(an) * rx * rr, Math.sin(an) * ry * rr); }   // chunky, angular rock
        g.closePath(); g.fill();
        if (!bump) { g.strokeStyle = 'rgba(30,20,40,0.22)'; g.lineWidth = 2.5; g.stroke(); }
        g.restore();
      }
    }
    for (let i = 0; i < 900; i++) { const v = R() > 0.5; g.fillStyle = bump ? `rgba(${v ? 255 : 0},${v ? 255 : 0},${v ? 255 : 0},0.1)` : `rgba(${v ? '255,240,220' : '30,20,40'},0.06)`; g.beginPath(); g.arc(R() * E, R() * E, 1 + R() * 5, 0, TAU); g.fill(); }
  };
  const drawMoss = (g, bump) => {
    const R = rng(37), s = 256;
    g.fillStyle = bump ? '#707070' : rgb(L.moss, 0.9); g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      const v = R(), x = R() * s, y = R() * s, r = 1.5 + R() * 6;
      g.fillStyle = bump ? `rgba(${v > 0.45 ? 255 : 0},${v > 0.45 ? 255 : 0},${v > 0.45 ? 255 : 0},0.2)` : (v > 0.6 ? `rgba(${L.mossHi[0]},${L.mossHi[1]},${L.mossHi[2]},${0.12 + R() * 0.2})` : `rgba(${Math.round(L.moss[0] * 0.45)},${Math.round(L.moss[1] * 0.5)},${Math.round(L.moss[2] * 0.4)},${0.12 + R() * 0.2})`);
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  };
  const drawWood = (g) => {
    const R = rng(51), s = 256; g.fillStyle = '#9a6a3c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 110; i++) { const y = R() * s; g.strokeStyle = `rgba(${50 + R() * 60},${28 + R() * 30},${10 + R() * 16},${0.2 + R() * 0.35})`; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + (R() - 0.5) * 12, s * 0.7, y + (R() - 0.5) * 12, s, y); g.stroke(); }
  };
  const mk = (draw, size = S) => ({ map: canvasTex(size, (g) => draw(g, false)), bump: canvasTex(size, (g) => draw(g, true), false) });
  const st = mk(drawStone), ea = mk(drawEarth, 512), mo = mk(drawMoss, 256), wd = canvasTex(256, drawWood);
  // a carved spiral, used as a rare decal on stone blocks
  const glyph = canvasTex(128, (g) => {
    g.lineCap = 'round';
    for (const [dx, dy, col, lw] of [[1.5, 2, 'rgba(255,255,255,0.5)', 7], [0, 0, 'rgba(34,26,44,0.78)', 7]]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (let t = 0.6; t < 14.5; t += 0.12) { const r = 5 + t * 3.1; g.lineTo(64 + dx + Math.cos(t) * r, 64 + dy + Math.sin(t) * r); } g.stroke();
    }
  });
  const M3 = (t, bumpScale, o = {}) => new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale, vertexColors: true, roughness: 0.95, ...o });
  cache[name] = {
    L,
    stone: M3(st, 3.4), earth: M3(ea, 3.4),
    glyph: new THREE.MeshStandardMaterial({ map: glyph, transparent: true, depthWrite: false, vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }),
    moss: new THREE.MeshStandardMaterial({ map: mo.map, bumpMap: mo.bump, bumpScale: 1.6, vertexColors: true, roughness: 1 }),
    blob: new THREE.MeshStandardMaterial({ color: 0xffffff, map: mo.map, roughness: 1 }),
    blade: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ map: wd, bumpMap: wd, bumpScale: 1.4, roughness: 0.75 }),
    woodEnd: new THREE.MeshStandardMaterial({ color: 0xe6c088, roughness: 0.7 }),
    thorn: new THREE.MeshStandardMaterial({ color: 0x4a1f52, roughness: 0.45 }),
    thornTip: new THREE.MeshStandardMaterial({ color: 0xff6b98, emissive: 0xff2f6a, emissiveIntensity: 0.9, roughness: 0.4 }),
    vine: new THREE.MeshStandardMaterial({ color: L.vine, roughness: 0.7 }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }),
    flower: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    propStone: new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 2.4, color: 0xd8d2cc, roughness: 0.95 }),
    bark: new THREE.MeshStandardMaterial({ map: wd, bumpMap: wd, bumpScale: 2.2, color: L.bark, roughness: 0.9 }),
    foliage: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    cap: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, emissive: L.capGlow || 0x000000, emissiveIntensity: L.capGlow ? 0.9 : 0 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 2.4, roughness: 0.4 }),
  };
  cache[name].photos = photoCount();
  photoSurfaces(cache[name], L);
  return cache[name];
}

// Real photographed surfaces (CC0, Poly Haven) replace the hand-drawn ones when they have loaded:
// layered cliff rock for the ground, an old stone wall for masonry, forest floor for the mossy tops,
// bark and planks for wood. Each comes with a normal map, so the sun picks out every crack. The
// pictures are stored nearly neutral and tinted with the world's own colours.
function photoSurfaces(S, L) {
  if (!photo('rock') || !photo('stone') || !photo('moss')) return;
  const grey = (im) => {                       // cool worlds: drain the photograph's own colour
    if (!L.cool) return im;
    const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
    const g = c.getContext('2d'); if ('filter' in g) g.filter = 'saturate(0.12)'; g.drawImage(im, 0, 0);
    return c;
  };
  const tex = (key, rep, colour = true, dip = 0) => {
    const im = photo(key); if (!im) return null;
    const t = new THREE.Texture(colour ? grey(im) : im);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
    t.rotation = dip;                         // rock beds dip a little, so the copies do not line up in rows
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  // tint so that the picture's average comes out as the world's colour c
  const tint = (c, k = 3.1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const hex = (h, k = 3.1) => new THREE.Color(h).multiplyScalar(k);
  const N = (v) => new THREE.Vector2(v, v);
  S.earth = new THREE.MeshStandardMaterial({ map: tex('rock', 1.5, true, 0.14), normalMap: tex('rock_n', 1.5, false, 0.14), normalScale: N(1.5), vertexColors: true, color: tint(L.earth, 2.25), roughness: 0.95 });
  S.stone = new THREE.MeshStandardMaterial({ map: tex('stone', 1), normalMap: tex('stone_n', 1, false), normalScale: N(1.6), vertexColors: true, color: tint(L.stone, 2.3), roughness: 0.92 });
  S.moss = new THREE.MeshStandardMaterial({ map: tex('moss', 0.5), normalMap: tex('moss_n', 0.5, false), normalScale: N(1.2), vertexColors: true, color: tint(L.moss, 3.0), roughness: 1 });
  S.blob = new THREE.MeshStandardMaterial({ map: tex('moss', 2), color: tint(L.moss, 3.0), roughness: 1 });
  S.propStone = new THREE.MeshStandardMaterial({ map: tex('stone', 1), normalMap: tex('stone_n', 1, false), normalScale: N(1.4), color: tint(L.stone, 2.3), roughness: 0.92 });
  if (photo('planks')) S.wood = new THREE.MeshStandardMaterial({ map: tex('planks', 1), normalMap: tex('planks_n', 1, false), normalScale: N(1.2), color: hex(L.cool ? 0xb0a8d8 : 0xe2c8a4, 2.6), roughness: 0.78 });
  if (photo('bark')) S.bark = new THREE.MeshStandardMaterial({ map: tex('bark', 1), normalMap: tex('bark_n', 1, false), normalScale: N(1.4), color: hex(L.bark, 2.6), roughness: 0.9 });
}

// ---- small geometry helpers ----
class Quads {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; this.n = 0; }
  add(v, uv, col) {   // 4 corners counter-clockwise, each [x,y,z]; uv [u,v]; col = brightness per corner
    for (let k = 0; k < 4; k++) { this.p.push(v[k][0], v[k][1], v[k][2]); this.u.push(uv[k][0], uv[k][1]); this.c.push(col[k], col[k], col[k]); }
    this.i.push(this.n, this.n + 1, this.n + 2, this.n, this.n + 2, this.n + 3); this.n += 4;
  }
  mesh(material) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = true;
    return m;
  }
}
class Inst {     // collects instances of one geometry
  constructor(geo, material, shadow = true) { this.geo = geo; this.mat = material; this.list = []; this.shadow = shadow; }
  add(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, color = 0xffffff) { this.list.push([x, y, z, sx, sy, sz, rx, ry, rz, color]); }
  mesh() {
    if (!this.list.length) return null;
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.list.length), o = new THREE.Object3D(), c = new THREE.Color();
    this.list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.scale.set(a[3], a[4], a[5]); o.rotation.set(a[6], a[7], a[8]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHex(a[9])); });
    m.castShadow = this.shadow; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }
}
const GEO = {};
function geos() {
  if (GEO.sphere) return GEO;
  GEO.sphere = new THREE.SphereGeometry(1, 12, 9);
  GEO.blade = new THREE.ConeGeometry(1, 1, 4); GEO.blade.translate(0, 0.5, 0);
  GEO.cone = new THREE.ConeGeometry(1, 1, 8); GEO.cone.translate(0, 0.5, 0);
  GEO.cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  GEO.box = new THREE.BoxGeometry(1, 1, 1);
  GEO.trunk = new THREE.CylinderGeometry(0.55, 1, 1, 10); GEO.trunk.translate(0, 0.5, 0);
  GEO.drum = new THREE.CylinderGeometry(1, 1, 1, 14); GEO.drum.translate(0, 0.5, 0);
  GEO.dome = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.32, 0.33, 1, 0); s.quadraticCurveTo(0.32, -0.33, 0, 0);
  GEO.leaf = new THREE.ShapeGeometry(s, 8);
  const p = GEO.leaf.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = p.getX(i); p.setZ(i, -0.35 * t * t + Math.abs(p.getY(i)) * 0.3); const k = 0.55 + 0.6 * t; col[i * 3] = k * 0.75; col[i * 3 + 1] = k; col[i * 3 + 2] = k * 0.55; }
  GEO.leaf.setAttribute('color', new THREE.BufferAttribute(col, 3)); GEO.leaf.computeVertexNormals();
  return GEO;
}

// ---- one chunk ----
function buildChunk(level, S, tx0, tx1, minRow, themeName) {
  const kit = PROPS ? KIT[themeName] : null, models = [], lights = [];
  const G = geos(), L = S.L, group = new THREE.Group();
  const stoneQ = new Quads(), earthQ = new Quads(), mossQ = new Quads(), glyphQ = new Quads();
  const blobs = new Inst(G.sphere, S.blob), blades = new Inst(G.blade, S.blade, false), flowers = new Inst(G.sphere, S.flower, false);
  const vines = new Inst(G.cyl, S.vine, false), leaves = new Inst(G.leaf, S.leaf), thorns = new Inst(G.cone, S.thorn), tips = new Inst(G.sphere, S.thornTip, false);
  const logs = new Inst(G.cyl, S.wood), ends = new Inst(G.cyl, S.woodEnd), planks = new Inst(G.box, S.wood);
  const trunks = new Inst(G.trunk, S.bark), drums = new Inst(G.drum, S.propStone), slabs = new Inst(G.box, S.propStone);
  const caps = new Inst(G.dome, S.cap), lamps = new Inst(G.sphere, S.lamp, false), foliage = new Inst(G.sphere, S.foliage);
  // free space above a tile, in tiles (also needs the two neighbours clear)
  const room = (tx, ty) => { let n = 0; while (n < 8 && ty - 1 - n >= -3 && !level.get(tx, ty - 1 - n) && !level.get(tx - 1, ty - 1 - n) && !level.get(tx + 1, ty - 1 - n)) n++; return n; };
  const zB = -D / 2 + 9;      // props stand at the back of the platform, behind the walking line
  const filled = (tx, ty) => level.isFilled(tx, ty);
  const mossCol = (r) => (r > 0.66 ? 0xffffff : r > 0.33 ? 0xdfeec8 : 0xb9d6a2);
  const H = level.rows;

  for (let tx = tx0 - 2; tx <= tx1 + 2; tx++) {
    if (tx < 0 || tx >= level.cols) continue;
    let depth = 0;
    for (let ty = Math.max(0, minRow - 1); ty <= H; ty++) {
      const below = ty === H;                                  // the strip under the map
      const t = below ? (filled(tx, H - 1) ? level.tiles[(H - 1) * level.cols + tx] : 0) : level.tiles[ty * level.cols + tx];
      const solid = t === GROUND || t === STONE;
      const x0 = tx * T, x1 = x0 + T, yT = -ty * T, yB = below ? yT - 130 : yT - T, z = D / 2;
      if (!solid) {
        depth = 0;
        if (below) continue;
        if (t === THORN) {
          for (let k = 0; k < 5; k++) {
            const r = hash2(tx * 7 + k, ty, 5), r2 = hash2(tx, ty * 5 + k, 9), h = 22 + r * 14, px = x0 + 6 + k * 9 + r2 * 4, pz = (r - 0.5) * 30, lean = (r2 - 0.5) * 0.7;
            thorns.add(px, yB, pz, 5.2, h, 5.2, 0, 0, -lean);
            tips.add(px + Math.sin(lean) * h, yB + Math.cos(lean) * h - 1.5, pz, 1.9, 2.6, 1.9);
          }
        } else if (t === LOG) {
          const lf = level.get(tx - 1, ty) === LOG, rt = level.get(tx + 1, ty) === LOG;
          logs.add(x0 + T / 2, yT - 12.5, 0, 12, T + 1, 12 + 3, 0, 0, Math.PI / 2);
          if (!lf) ends.add(x0 - 0.5, yT - 12.5, 0, 12.6, 2.5, 15.5, 0, 0, Math.PI / 2);
          if (!rt) ends.add(x1 + 0.5, yT - 12.5, 0, 12.6, 2.5, 15.5, 0, 0, Math.PI / 2);
          for (let k = 0; k < 3; k++) { const r = hash2(tx * 3 + k, ty, 21); blobs.add(x0 + 8 + k * 16 + r * 6, yT - 1.5, (r - 0.5) * 12, 9 + r * 4, 4, 8, 0, 0, 0, mossCol(r)); }
        } else if (t === PLANK) {
          for (let k = 0; k < 3; k++) { const r = hash2(tx * 3 + k, ty, 31); planks.add(x0 + 8 + k * 16, yT - 4.5 - r * 1.5, 0, 14, 7, 44 + r * 6, 0, (r - 0.5) * 0.12, (r - 0.5) * 0.08); }
          planks.add(x0 + T / 2, yT - 9, 20, T, 3, 3); planks.add(x0 + T / 2, yT - 9, -20, T, 3, 3);
        }
        continue;
      }
      const up = !below && ty > 0 ? filled(tx, ty - 1) : (below ? true : false);
      const down = below ? true : filled(tx, ty + 1) || ty === H - 1;
      const sT = 1.06 - Math.min(depth, 6) * 0.095, sB = (1.06 - Math.min(depth + 1, 6) * 0.095) * (down ? 1 : 0.62);
      const jit = t === STONE ? 0.94 + hash2(tx, ty, 3) * 0.12 : 1;
      const q = t === STONE ? stoneQ : earthQ, P = t === STONE ? 192 : 384;
      q.add([[x0, yB, z], [x1, yB, z], [x1, yT, z], [x0, yT, z]],
        [[x0 / P, yB / P], [x1 / P, yB / P], [x1 / P, yT / P], [x0 / P, yT / P]],
        [sB * jit, sB * jit, (up ? sT : sT * 0.8) * jit, (up ? sT : sT * 0.8) * jit]);
      if (t === STONE && !below && up && hash2(tx, ty, 91) > 0.93) {
        const gx = x0 + 3, gy = yB + 3;
        glyphQ.add([[gx, gy, z + 0.5], [gx + 42, gy, z + 0.5], [gx + 42, gy + 42, z + 0.5], [gx, gy + 42, z + 0.5]], [[0, 0], [1, 0], [1, 1], [0, 1]], [sT, sT, sT, sT]);
      }
      // side faces are edge-on, but a darker sliver sells the corner where a block ends
      if (!below && !filled(tx - 1, ty)) q.add([[x0, yB, -z], [x0, yB, z], [x0, yT, z], [x0, yT, -z]], [[0, yB / 192], [0.3, yB / 192], [0.3, yT / 192], [0, yT / 192]], [0.5, 0.6, 0.6, 0.5]);
      if (!below && !filled(tx + 1, ty)) q.add([[x1, yB, z], [x1, yB, -z], [x1, yT, -z], [x1, yT, z]], [[0, yB / 192], [0.3, yB / 192], [0.3, yT / 192], [0, yT / 192]], [0.5, 0.42, 0.42, 0.5]);
      if (!up && !below) {
        // mossy top face
        const lite = t === STONE ? 0.95 : 1.05;
        mossQ.add([[x0, yT, z], [x1, yT, z], [x1, yT, -z], [x0, yT, -z]],
          [[x0 / 128, z / 128], [x1 / 128, z / 128], [x1 / 128, -z / 128], [x0 / 128, -z / 128]], [1.1 * lite, 1.1 * lite, 0.82 * lite, 0.82 * lite]);
        const endL = !filled(tx - 1, ty), endR = !filled(tx + 1, ty);
        for (let k = 0; k < 4; k++) {          // lumpy moss lip over the front edge, with drips
          const r = hash2(tx * 4 + k, ty, 41), r2 = hash2(tx, ty * 4 + k, 43);
          blobs.add(x0 + 6 + k * 12 + (r - 0.5) * 6, yT - 2.5 - r2 * 3, z + 1, 9 + r * 4, 5.5 + r2 * 3.5, 7, 0, 0, 0, mossCol(r2));
          if (r > 0.62) blobs.add(x0 + 6 + k * 12, yT - 9 - r2 * 9, z + 2, 3.6 + r2 * 2, 7 + r * 9, 3.6, 0, 0, 0, mossCol(r));
          blobs.add(x0 + 6 + k * 12 + (r2 - 0.5) * 8, yT + 1.5, -z + 2, 10 + r2 * 5, 5 + r * 4, 8, 0, 0, 0, mossCol(1 - r));
        }
        if (endL) blobs.add(x0 + 2, yT - 4, 4, 9, 8, z * 0.95, 0, 0, 0, mossCol(0.5));
        if (endR) blobs.add(x1 - 2, yT - 4, 4, 9, 8, z * 0.95, 0, 0, 0, mossCol(0.2));
        // grass blades
        const nb = t === STONE ? 4 : 8;
        for (let k = 0; k < nb; k++) {
          const r = hash2(tx * 9 + k, ty, 51), r2 = hash2(tx, ty * 9 + k, 53), r3 = hash2(tx + k, ty + k, 57);
          blades.add(x0 + r * T, yT - 0.5, (r2 - 0.5) * (D - 12), 1.5 + r3, 9 + r3 * 11, 1.5 + r3, (r2 - 0.5) * 0.6, r * 6, (r - 0.5) * 0.7, L.grass[Math.floor(r3 * 3) % 3]);
        }
        // a flower now and then
        const fr = hash2(tx, ty, 61);
        if (fr > 0.7) { const fx = x0 + 10 + fr * 20, fz = (hash2(tx, ty, 63) - 0.5) * 30, fh = 12 + fr * 8; vines.add(fx, yT + fh / 2, fz, 0.7, fh, 0.7, 0, 0, 0); flowers.add(fx, yT + fh, fz, 3.2, 3.2, 3.2, 0, 0, 0, L.flowers[Math.floor(fr * 97) % L.flowers.length]); }
        // a fern / leaf clump on some tiles (behind the walking line)
        const lr = hash2(tx, ty, 71);
        if (lr > 0.72 && !endL && !endR) for (let k = 0; k < 5; k++) { const a = 0.5 + k * 0.52 + (hash2(tx + k, ty, 73) - 0.5) * 0.3, len = 20 + hash2(tx, ty + k, 75) * 16; leaves.add(x0 + T / 2, yT, -z + 10 + k, len, len * 0.9, 1, 0, (k - 2) * 0.25, a, k % 2 ? 0x9be04e : 0x6fc44a); }
        // hanging vines on some front edges
        const vr = hash2(tx, ty, 81);
        if (vr > 0.78) {
          const vx = x0 + 8 + vr * 30, len = 30 + hash2(tx, ty, 83) * 90;
          vines.add(vx, yT - len / 2 - 4, z + 2.5, 1.1, len, 1.1, 0, 0, (vr - 0.89) * 0.5);
          for (let k = 1; k < len / 13; k++) leaves.add(vx + (k % 2 ? 1 : -1) * 1.5, yT - 4 - k * 13, z + 3, 9, 7, 1, 0, 0, k % 2 ? -0.6 : Math.PI + 0.6, 0x7fc85a);
        }
        // bigger scenery standing behind the path: trees, broken pillars, arches, leafy plants, mushrooms, lamps
        const pr = hash2(tx, ty, 101), pr2 = hash2(tx, ty, 103), pr3 = hash2(tx, ty, 107), free = room(tx, ty), PP = L.props, cx = x0 + T / 2;
        const flat = filled(tx - 1, ty) && filled(tx + 1, ty) && !filled(tx - 1, ty - 1) && !filled(tx + 1, ty - 1);
        // a modelled prop (barrel, lantern post, gravestone, tree...) where one fits
        let placed = false;
        if (flat && tx % 3 === 0 && kit && hash2(tx, ty, 131) < kit.rate) {
          let pick = hash2(tx, ty, 137) * kit.total, m = null;
          for (const c of kit.list) { pick -= c[3]; if (pick <= 0) { m = c; break; } }
          const o4 = m ? m[4] : null;
          let fits = m && PROPS[m[0]] && free >= m[2];
          if (fits && o4.wide) for (let k = 2; k <= o4.wide + 1 && fits; k++) fits = filled(tx - k, ty) && filled(tx + k, ty) && !filled(tx - k, ty - 1) && !filled(tx + k, ty - 1) && room(tx - k + 1, ty) >= m[2] && room(tx + k - 1, ty) >= m[2];
          if (fits) {
            const o = PROPS[m[0]].clone(true), sc = m[1] * (0.93 + pr * 0.14), side = o4.flip && pr2 > 0.5 ? -1 : 1;
            o.scale.setScalar(sc); o.position.set(cx, yT + (o4.dy || 0) * sc - 1, zB + 2);
            o.rotation.y = (o4.yaw || 0) * side + (o4.spin ? (pr3 - 0.5) * o4.spin : 0);
            models.push(o); placed = true;
            if (o4.light) lights.push({ x: cx + o4.light[0] * side, y: -(yT + o4.light[1]) + K * (zB + 2), key: o4.light[2], s: o4.light[3] });
          }
        }
        if (flat && tx % 3 === 0 && !placed) {
          if (pr > PP.tree && free >= 5 && t === GROUND) {
            const hgt = 120 + pr2 * 70, lean = (pr3 - 0.5) * 0.3;
            trunks.add(cx, yT - 2, zB, 10, hgt, 10, 0, 0, lean);
            const tx2 = cx - Math.sin(lean) * hgt, ty2 = yT + Math.cos(lean) * hgt;
            for (let k = 0; k < 8; k++) { const a = hash2(tx + k, ty, 109), b2 = hash2(tx, ty + k, 113), q = 30 + a * 22; foliage.add(tx2 + (a - 0.5) * 90, ty2 + (b2 - 0.35) * 56, zB - 6 + (k % 3) * 9, q, q * 0.8, q * 0.8, 0, 0, 0, L.canopy[k % 3]); }
            for (let k = 0; k < 3; k++) { const a = hash2(tx + k, ty, 117), vl = 30 + a * 60; vines.add(tx2 - 36 + k * 36, ty2 - 14 - vl / 2, zB + 8, 1.0, vl, 1.0); }
          } else if (pr2 > PP.pillar && free >= 3) {
            const n = 2 + Math.floor(pr3 * 3), broken = pr > 0.45;
            slabs.add(cx, yT + 5, zB, 36, 10, 30);
            for (let k = 0; k < n; k++) drums.add(cx + (broken && k === n - 1 ? 3 : 0), yT + 10 + k * 26, zB, 13 - (k % 2), 26, 13 - (k % 2), 0, k * 0.9, broken && k === n - 1 ? 0.08 : 0);
            if (!broken) slabs.add(cx, yT + 15 + n * 26, zB, 36, 10, 30); else blobs.add(cx + 2, yT + 12 + n * 26, zB, 13, 6, 12, 0, 0, 0, 0xcfe6b0);
            // sometimes a second pillar and a lintel make an arch
            if (!broken && pr3 > 0.55 && filled(tx + 2, ty) && !filled(tx + 2, ty - 1) && room(tx + 2, ty) >= 3) {
              slabs.add(cx + 96, yT + 5, zB, 36, 10, 30);
              for (let k = 0; k < n; k++) drums.add(cx + 96, yT + 10 + k * 26, zB, 13 - (k % 2), 26, 13 - (k % 2), 0, k * 1.3, 0);
              slabs.add(cx + 48, yT + 24 + n * 26, zB, 140, 16, 30, 0, 0, 0.012);
              blobs.add(cx + 30, yT + 33 + n * 26, zB, 30, 6, 13, 0, 0, 0, 0xdfeec8);
            }
          } else if (pr3 > PP.shroom && free >= 2) {
            for (let k = 0; k < 3; k++) { const a = hash2(tx + k, ty, 121), sh = 16 + a * 26, sx2 = cx - 16 + k * 16; drums.add(sx2, yT - 1, zB + k * 3, 3 + a * 2, sh, 3 + a * 2, 0, 0, (a - 0.5) * 0.3); caps.add(sx2 - (a - 0.5) * 0.3 * sh, yT + sh - 2, zB + k * 3, 11 + a * 8, 8 + a * 5, 11 + a * 8, 0, 0, (a - 0.5) * 0.3, L.caps[k % L.caps.length]); }
          } else if (PP.lamp && pr > PP.lamp && free >= 3) {
            drums.add(cx, yT - 1, zB, 2.4, 78, 2.4); slabs.add(cx + 9, yT + 76, zB, 22, 3, 3);
            lamps.add(cx + 17, yT + 64, zB, 7, 9, 7);
          } else if (pr > PP.plant && free >= 2) {
            for (let k = 0; k < 7; k++) { const a = 0.35 + k * 0.4 + (hash2(tx + k, ty, 123) - 0.5) * 0.25, len = 34 + hash2(tx, ty + k, 127) * 30; leaves.add(cx, yT - 1, zB + k, len, len * 0.8, 1, 0, (k - 3) * 0.22, a, k % 2 ? 0x8fd84a : 0x5fb23a); }
          }
        }
      }
      depth++;
    }
  }
  const gm = glyphQ.mesh(S.glyph); if (gm) { gm.castShadow = false; gm.renderOrder = 2; group.add(gm); }
  for (const m of [stoneQ.mesh(S.stone), earthQ.mesh(S.earth), mossQ.mesh(S.moss), blobs.mesh(), blades.mesh(), flowers.mesh(), vines.mesh(), leaves.mesh(), thorns.mesh(), tips.mesh(), logs.mesh(), ends.mesh(), planks.mesh(), trunks.mesh(), drums.mesh(), slabs.mesh(), caps.mesh(), lamps.mesh(), foliage.mesh()]) if (m) group.add(m);
  // tilt: shear so +Z (towards the viewer) drops down the screen and the top faces show
  for (const o of models) group.add(o);
  group.userData.lights = lights;
  group.matrixAutoUpdate = false;
  group.matrix.set(1, 0, 0, 0, 0, 1, -K, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  return group;
}

function lightRig(scene, L, opts = {}) {
  if (opts.env) { scene.environment = getEnv(); scene.environmentIntensity = 0.3; }
  const key = new THREE.DirectionalLight(L.key, L.keyI); scene.add(key); scene.add(key.target);
  key.castShadow = opts.shadows === undefined ? SHADOWS : opts.shadows; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 1.2; key.shadow.radius = 3;
  // strong sun, modest sky fill: lit tops against shaded faces give the scene its contrast
  key.intensity = L.keyI * 1.18;
  scene.add(new THREE.HemisphereLight(L.sky, L.ground, L.hemiI * (opts.env ? 0.8 : 0.92)));
  return key;
}

// Compile the terrain shaders ahead of time (in the background where supported), so the first
// level does not have to wait for them.
export function prewarmTerrain() {
  const r = getRenderer();
  if (!r || !r.compileAsync || /[?&]art2d/.test(location.search)) return Promise.resolve();
  return loadScenery().then(() => prewarmNow(r)).then(() => prewarmScenery()).catch(() => {});
}
function prewarmNow(r) {
  try {
    const level = new Level({ map: ['........', '..o.....', '.==.--.^', '########', 'RRRR####', 'RRRR####'] });
    const S = surfaces('sky'), scene = new THREE.Scene();
    lightRig(scene, S.L);
    const group = buildChunk(level, S, 0, 7, 0, 'sky');
    scene.add(group);
    const cam = new THREE.OrthographicCamera(0, 400, 100, -300, 1, 3000); cam.position.set(0, 0, 1500);
    return r.compileAsync(scene, cam).catch(() => {});
  } catch (e) { return Promise.resolve(); }
}

export function bakeTerrain3D(level, themeName, scale, opts = {}) {
  if (/[?&]art2d/.test(location.search) || !getRenderer()) return null;
  try {
    const tS = performance.now();
    const S = surfaces(themeName), L = S.L, chunks = [], lights = [];
    const prof = { surfaces: performance.now() - tS, build: 0, render: 0, copy: 0, n: 0 };
    window.__terrainProf = prof;
    const scene = new THREE.Scene();
    const key = lightRig(scene, L, opts);
    const nChunks = Math.ceil(level.cols / CHUNK_TILES);
    for (let c = 0; c < nChunks; c++) {
      const tx0 = c * CHUNK_TILES, tx1 = Math.min(level.cols - 1, tx0 + CHUNK_TILES - 1);
      let minRow = level.rows, bottomFilled = false;
      for (let tx = tx0 - 1; tx <= tx1 + 1; tx++) {
        if (tx < 0 || tx >= level.cols) continue;
        for (let ty = 0; ty < level.rows; ty++) if (level.get(tx, ty)) { minRow = Math.min(minRow, ty); break; }
        if (level.isFilled(tx, level.rows - 1)) bottomFilled = true;
      }
      if (minRow >= level.rows) continue;
      const x0 = tx0 * T - M, y0 = Math.max(-5 * T, (minRow - 5) * T), w = (tx1 - tx0 + 1) * T + 2 * M;
      const h = level.rows * T + (bottomFilled ? 90 : 40) - y0;
      let tA = performance.now();
      const group = buildChunk(level, S, tx0, tx1, minRow, themeName);
      for (const l of group.userData.lights) lights.push(l);
      scene.add(group);
      prof.build += performance.now() - tA; tA = performance.now();
      const cam = new THREE.OrthographicCamera(x0, x0 + w, -y0, -(y0 + h), 1, 3000);
      cam.position.set(0, 0, 1500);
      const cx = x0 + w / 2, cy = -(y0 + h / 2);
      key.target.position.set(cx, cy, 0); key.position.set(cx - 520, cy + 900, 780);
      const sc = key.shadow.camera, R = Math.max(w, h) * 0.75;
      sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 50; sc.far = 3200; sc.updateProjectionMatrix();
      const gl = renderScene(scene, cam, w * scale, h * scale);
      prof.render += performance.now() - tA; tA = performance.now();
      const out = document.createElement('canvas'); out.width = gl.width; out.height = gl.height;
      out.getContext('2d').drawImage(gl, 0, 0);
      prof.copy += performance.now() - tA; prof.n++;
      out.s = scale; out.ox = 0; out.oy = 0; out.lw = w; out.lh = h;
      chunks.push({ canvas: out, x: x0, y: y0, w, h });
      scene.remove(group);
      group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry && !o.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    }
    chunks.lights = lights;
    return chunks;
  } catch (e) {
    console.warn('3D terrain failed, using the drawn terrain', e);
    return null;
  }
}
