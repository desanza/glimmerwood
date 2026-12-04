// Bakes the level's tiles into large chunk textures: mossy earth, ruin stones, logs, planks, thorns,
// plus seeded background props (ferns, flowers, mushrooms) growing on the surfaces.
import { T, GROUND, STONE, LOG, PLANK, THORN } from '../game/level.js';
import { hash2, RNG, mixHex, rgba, TAU } from '../engine/util.js';
import { bake } from '../engine/view.js';
import * as P from './paint.js';

export const THEMES = {
  sky: {
    soilTop: '#a08a74', soilDeep: '#4d4560', soilDark: '#262036', pebble: '#c4b29a', pebble2: '#655a74',
    mossTop: '#efff8f', moss: '#97d93f', mossDark: '#3f8a2e', blade: '#c2f25e', blade2: '#6fc23c',
    stone: '#c2b8a6', stoneHi: '#f2ece0', stoneDark: '#6f6a7c', mortar: '#3b3546', stoneMoss: '#97d93f',
    logTop: '#c48c52', log: '#87582f', logDark: '#40261a', ring: '#efcd96', ringLine: '#b98a55',
    plank: '#c9925a', plankDark: '#6a4226',
    thornBase: '#3c1f40', thorn: '#8a2f63', thornTip: '#ff6b98',
    flowers: [['#ffffff', '#ffd23f'], ['#ff8fc0', '#fff3a0'], ['#a7e8ff', '#ffffff'], ['#ffd84a', '#ff8a3a']],
    mush: [['#ff6b4a', '#c23a2a'], ['#ff5c9a', '#b82d66']],
    fern: '#3f9a45', fernDark: '#2c6e35', tuft: '#5cb84a', tuft2: '#97d93f',
  },
  forest: {
    soilTop: '#8b5a3a', soilDeep: '#3a2232', soilDark: '#1f1019', pebble: '#a87652', pebble2: '#5e3829',
    mossTop: '#d2f77a', moss: '#6cc944', mossDark: '#2c7231', blade: '#97ea5c', blade2: '#4cb23c',
    stone: '#8fa0aa', stoneHi: '#d0dde2', stoneDark: '#4f5c69', mortar: '#28303a', stoneMoss: '#6cc944',
    logTop: '#c48c52', log: '#87582f', logDark: '#40261a', ring: '#efcd96', ringLine: '#b98a55',
    plank: '#c08a54', plankDark: '#6a4226',
    thornBase: '#3c1f40', thorn: '#8a2f63', thornTip: '#ff6b98',
    flowers: [['#ffffff', '#ffd23f'], ['#ff8fc0', '#fff3a0'], ['#ffd84a', '#ff8a3a'], ['#a7e8ff', '#ffffff']],
    mush: [['#ff6b4a', '#c23a2a'], ['#ff9c3c', '#c85a1c'], ['#ff5c9a', '#b82d66']],
    fern: '#3f9a45', fernDark: '#2c6e35', tuft: '#3d8f3c', tuft2: '#5cb84a',
  },
  ruins: {
    soilTop: '#a0623f', soilDeep: '#4a2533', soilDark: '#26111c', pebble: '#c27f55', pebble2: '#6b3528',
    mossTop: '#f2e07a', moss: '#b3c94a', mossDark: '#6b7a2a', blade: '#e6d66a', blade2: '#a6b843',
    stone: '#c79a7a', stoneHi: '#f3d2b2', stoneDark: '#7a4c45', mortar: '#3a2028', stoneMoss: '#a5b844',
    logTop: '#c48c52', log: '#87582f', logDark: '#40261a', ring: '#efcd96', ringLine: '#b98a55',
    plank: '#d29a5c', plankDark: '#7a4a28',
    thornBase: '#3a1a2c', thorn: '#7c2a4a', thornTip: '#ff7a5a',
    flowers: [['#fff1d6', '#ff9a3c'], ['#ff7a5a', '#ffe08a']],
    mush: [['#ff8a4a', '#b8441f']],
    fern: '#8a9a3a', fernDark: '#5d6b25', tuft: '#9aa840', tuft2: '#c9c25a',
  },
  festival: {
    soilTop: '#4b3a7a', soilDeep: '#1d1536', soilDark: '#0d0a1c', pebble: '#6a55a0', pebble2: '#2a2050',
    mossTop: '#8ff0d0', moss: '#3cb59a', mossDark: '#1d6a63', blade: '#7de8c6', blade2: '#2f9e8a',
    stone: '#6d6aa6', stoneHi: '#a9a6e0', stoneDark: '#3a3770', mortar: '#15122e', stoneMoss: '#3cb59a',
    logTop: '#a8724a', log: '#6e4630', logDark: '#2e1c18', ring: '#e8c08a', ringLine: '#a87a4a',
    plank: '#c9894e', plankDark: '#5c3820',
    thornBase: '#2a1438', thorn: '#6a2a7a', thornTip: '#ff6ad5',
    flowers: [['#ffd84a', '#ff5a8a'], ['#9be7ff', '#ffffff'], ['#ff8fc0', '#ffd84a']],
    mush: [['#7ad8ff', '#2a7aa8'], ['#ff7ad0', '#a83a8a']],
    fern: '#2f8a7a', fernDark: '#1c5a55', tuft: '#2a8a78', tuft2: '#47b39a',
    glowMush: true,
  },
};

export const CHUNK_TILES = 16;
const M = 48; // margin around each chunk for overhangs

function rr(g, x, y, w, h, r) {
  if (g.roundRect) { g.beginPath(); g.roundRect(x, y, w, h, r); return; }
  g.beginPath(); g.rect(x, y, w, h);
}

export function bakeTerrain(level, themeName, scale) {
  const th = THEMES[themeName] || THEMES.forest;
  const chunks = [];
  const nChunks = Math.ceil(level.cols / CHUNK_TILES);
  for (let c = 0; c < nChunks; c++) {
    const tx0 = c * CHUNK_TILES, tx1 = Math.min(level.cols - 1, tx0 + CHUNK_TILES - 1);
    let minRow = level.rows, bottomFilled = false;
    for (let tx = tx0 - 1; tx <= tx1 + 1; tx++) {
      for (let ty = 0; ty < level.rows; ty++) if (level.get(tx, ty) && tx >= 0 && tx < level.cols) { minRow = Math.min(minRow, ty); break; }
      if (tx >= 0 && tx < level.cols && level.isFilled(tx, level.rows - 1)) bottomFilled = true;
    }
    if (minRow >= level.rows) continue;
    const x0 = tx0 * T - M;
    const y0 = Math.max(-4 * T, (minRow - 3) * T);
    const w = (tx1 - tx0 + 1) * T + 2 * M;
    const yEnd = level.rows * T + (bottomFilled ? 90 : 40);
    const h = yEnd - y0;
    const canvas = bake(w, h, (g) => {
      g.translate(-x0, -y0);
      const txa = tx0 - 2, txb = tx1 + 2, tya = Math.max(0, minRow - 1), tyb = level.rows - 1;
      // 1. background props
      for (let ty = tya; ty <= tyb; ty++) for (let tx = txa; tx <= txb; tx++) {
        const t = level.get(tx, ty);
        if ((t === GROUND || t === STONE) && !level.isFilled(tx, ty - 1) && level.get(tx, ty - 1) === 0 && tx >= 0 && tx < level.cols) backProps(g, tx, ty, th);
      }
      // 2. bottom fill below the map
      for (let tx = txa; tx <= txb; tx++) {
        if (tx < 0 || tx >= level.cols || !level.isFilled(tx, level.rows - 1)) continue;
        const lf = level.isFilled(tx - 1, level.rows - 1), rt = level.isFilled(tx + 1, level.rows - 1);
        g.fillStyle = th.soilDeep;
        g.fillRect(tx * T - (lf ? 0.6 : 0), level.rows * T - 1, T + (lf ? 0.6 : 0) + (rt ? 0.6 : 0), 422);
        if (!lf) sideShade(g, tx * T, level.rows * T - 1, 422, true, th);
        if (!rt) sideShade(g, tx * T + T, level.rows * T - 1, 422, false, th);
      }
      // 3. bodies
      for (let ty = tya; ty <= tyb; ty++) for (let tx = txa; tx <= txb; tx++) {
        if (tx < 0 || tx >= level.cols) continue;
        const t = level.get(tx, ty);
        if (t === GROUND) groundBody(g, level, tx, ty, th);
        else if (t === STONE) stoneBody(g, level, tx, ty, th);
      }
      for (let ty = tya; ty <= tyb; ty++) for (let tx = txa; tx <= txb; tx++) {
        if (tx < 0 || tx >= level.cols) continue;
        const t = level.get(tx, ty);
        if (t === LOG) logTile(g, level, tx, ty, th);
        else if (t === PLANK) plankTile(g, level, tx, ty, th);
        else if (t === THORN) thornTile(g, level, tx, ty, th);
      }
      // 4. caps
      for (let ty = tya; ty <= tyb; ty++) for (let tx = txa; tx <= txb; tx++) {
        if (tx < 0 || tx >= level.cols) continue;
        const t = level.get(tx, ty);
        if (t === GROUND && !level.isFilled(tx, ty - 1)) grassCap(g, level, tx, ty, th);
        if (t === STONE && !level.isFilled(tx, ty - 1)) stoneMoss(g, level, tx, ty, th);
      }
    }, scale);
    chunks.push({ canvas, x: x0, y: y0, w, h });
  }
  return chunks;
}

function sideShade(g, x, y, h, left, th) {
  const gr = g.createLinearGradient(x, 0, x + (left ? 14 : -14), 0);
  gr.addColorStop(0, rgba(th.soilDark, 0.55)); gr.addColorStop(1, rgba(th.soilDark, 0));
  g.fillStyle = gr; g.fillRect(left ? x : x - 14, y, 14, h);
}

function backProps(g, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const r = hash2(tx, ty, 7), r2 = hash2(tx, ty, 8);
  const px = x + 8 + r2 * (T - 16);
  if (r < 0.2) P.grassTuft(g, px, y + 6, 26 + r2 * 18, th.tuft, tx * 31 + ty, th.tuft2);
  else if (r < 0.31) P.fern(g, px, y + 8, 46 + r2 * 26, th.fern, tx * 17 + ty, th.fernDark);
  else if (r < 0.38) {
    const fc = th.flowers[Math.floor(r2 * th.flowers.length)];
    P.flower(g, px - 6, y + 6, 22 + r2 * 10, fc[0], fc[1]);
    P.flower(g, px + 5, y + 6, 16 + r2 * 8, fc[0], fc[1]);
  } else if (r < 0.43) {
    const mc = th.mush[Math.floor(r2 * th.mush.length)];
    P.mushroom(g, px, y + 6, 13 + r2 * 7, mc[0], mc[1], !!th.glowMush, tx + ty * 7);
    P.mushroom(g, px + 11, y + 6, 8 + r2 * 4, mc[0], mc[1], !!th.glowMush, tx + ty * 9);
  } else if (r < 0.46) P.rock(g, px, y + 6, 10 + r2 * 8, th.stone, th.stoneHi, tx * 3 + ty);
}

function groundBody(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const up = lv.isFilled(tx, ty - 1), dn = lv.isFilled(tx, ty + 1) || ty === lv.rows - 1, lf = lv.isFilled(tx - 1, ty), rt = lv.isFilled(tx + 1, ty);
  let d = 0; while (d < 6 && lv.isFilled(tx, ty - 1 - d)) d++;
  const c0 = mixHex(th.soilTop, th.soilDeep, Math.min(1, d / 3.5)), c1 = mixHex(th.soilTop, th.soilDeep, Math.min(1, (d + 1) / 3.5));
  const R = 18;
  const tl = !up && !lf ? R : 0, tr = !up && !rt ? R : 0, bl = !dn && !lf ? R : 0, br = !dn && !rt ? R : 0;
  const gr = g.createLinearGradient(0, y, 0, y + T); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr;
  rr(g, x - (lf ? 0.7 : 0), y - (up ? 0.7 : 0), T + (lf ? 0.7 : 0) + (rt ? 0.7 : 0), T + (up ? 0.7 : 0) + (dn ? 0.7 : 0), [tl, tr, br, bl]);
  g.fill();
  // pebbles & roots
  const rnd = new RNG(tx * 7919 + ty * 104729);
  const n = 3 + rnd.int(0, 3);
  for (let i = 0; i < n; i++) {
    const px = x + rnd.range(6, T - 6), py = y + rnd.range(8, T - 6);
    g.fillStyle = rgba(rnd.chance(0.5) ? th.pebble : th.pebble2, rnd.range(0.35, 0.7));
    g.beginPath(); g.ellipse(px, py, rnd.range(2, 5), rnd.range(1.5, 3.2), rnd.range(0, 3), 0, TAU); g.fill();
  }
  if (d <= 1 && rnd.chance(0.35)) {
    const sx = x + rnd.range(10, T - 10), sy = y + rnd.range(14, T - 10), s = rnd.range(6, 10);
    g.fillStyle = th.pebble2; g.beginPath(); g.ellipse(sx, sy, s, s * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = rgba('#ffffff', 0.18); g.beginPath(); g.ellipse(sx - s * 0.3, sy - s * 0.3, s * 0.45, s * 0.25, -0.3, 0, TAU); g.fill();
  }
  if (rnd.chance(0.3)) {
    g.strokeStyle = rgba(th.soilDark, 0.5); g.lineWidth = 1.6;
    const sx = x + rnd.range(0, T), sy = y + rnd.range(6, T);
    g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + rnd.range(-14, 14), sy + 8, sx + rnd.range(-20, 20), sy + rnd.range(10, 22)); g.stroke();
  }
  // shading on open sides
  if (!lf) sideShade(g, x, y + (up ? 0 : 10), T - (up ? 0 : 10) - (dn ? 0 : 10), true, th);
  if (!rt) sideShade(g, x + T, y + (up ? 0 : 10), T - (up ? 0 : 10) - (dn ? 0 : 10), false, th);
  if (!dn) {
    // underside: darker band + hanging roots + dangling clump
    const ug = g.createLinearGradient(0, y + T - 16, 0, y + T);
    ug.addColorStop(0, rgba(th.soilDark, 0)); ug.addColorStop(1, rgba(th.soilDark, 0.6));
    g.fillStyle = ug; rr(g, x, y + T - 16, T, 16, [0, 0, br, bl]); g.fill();
    g.fillStyle = mixHex(th.soilDeep, th.soilDark, 0.4);
    const cx = x + T / 2 + rnd.range(-8, 8), dl = rnd.range(10, 22);
    g.beginPath(); g.moveTo(cx - 16, y + T - 2); g.quadraticCurveTo(cx - 6, y + T + dl * 0.7, cx, y + T + dl); g.quadraticCurveTo(cx + 6, y + T + dl * 0.7, cx + 16, y + T - 2); g.closePath(); g.fill();
    g.strokeStyle = rgba(th.soilDark, 0.8); g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const rx = x + rnd.range(6, T - 6), rl = rnd.range(8, 26);
      g.beginPath(); g.moveTo(rx, y + T - 2); g.quadraticCurveTo(rx + rnd.range(-6, 6), y + T + rl * 0.5, rx + rnd.range(-8, 8), y + T + rl); g.stroke();
    }
  }
}

function grassCap(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const contL = lv.get(tx - 1, ty) === GROUND && !lv.isFilled(tx - 1, ty - 1);
  const contR = lv.get(tx + 1, ty) === GROUND && !lv.isFilled(tx + 1, ty - 1);
  const rnd = new RNG(tx * 3301 + ty * 7);
  const x0 = x - (contL ? 0.8 : 6), x1 = x + T + (contR ? 0.8 : 6);
  const gr = g.createLinearGradient(0, y - 6, 0, y + 20);
  gr.addColorStop(0, th.mossTop); gr.addColorStop(0.35, th.moss); gr.addColorStop(1, th.mossDark);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(x0, y + (contL ? 0 : 5));
  if (!contL) g.quadraticCurveTo(x0, y - 3, x0 + 8, y - 3);
  g.lineTo(x1 - (contR ? 0 : 8), y - 3);
  if (!contR) { g.quadraticCurveTo(x1, y - 3, x1, y + 5); g.quadraticCurveTo(x1 + 1, y + 16, x1 - 4, y + 22); }
  else g.lineTo(x1, y + 14);
  // scalloped lower edge back to the left
  const steps = 4;
  let cx = contR ? x1 : x1 - 4;
  for (let i = 0; i < steps; i++) {
    const nx = x1 - ((i + 1) / steps) * (x1 - x0) + (i === steps - 1 && !contL ? 4 : 0);
    const dep = (hash2(Math.floor(nx), ty, 3) * 9) + 11;
    g.quadraticCurveTo((cx + nx) / 2, y + dep + 6, nx, y + 12 + hash2(Math.floor(nx), ty, 5) * 4);
    cx = nx;
  }
  if (!contL) g.quadraticCurveTo(x0 - 1, y + 16, x0, y + 5);
  g.closePath(); g.fill();
  // drips over open ends
  g.fillStyle = th.moss;
  if (!contL) { g.beginPath(); g.ellipse(x0 + 2, y + 22 + rnd.range(0, 6), 3, 6, 0, 0, TAU); g.fill(); }
  if (!contR) { g.beginPath(); g.ellipse(x1 - 2, y + 24 + rnd.range(0, 6), 3, 7, 0, 0, TAU); g.fill(); }
  // highlight
  g.strokeStyle = rgba('#ffffff', 0.35); g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0 + (contL ? 0 : 8), y - 1.5); g.lineTo(x1 - (contR ? 0 : 8), y - 1.5); g.stroke();
  // blades
  for (let i = 0; i < 11; i++) {
    const bx = x + rnd.range(-2, T + 2), h = rnd.range(5, 13), lean = rnd.range(-4, 4);
    g.fillStyle = rnd.chance(0.5) ? th.blade : th.blade2;
    g.beginPath(); g.moveTo(bx - 2, y + 1); g.quadraticCurveTo(bx + lean * 0.4, y - h * 0.6, bx + lean, y - h); g.quadraticCurveTo(bx + lean * 0.3 + 1, y - h * 0.4, bx + 2, y + 1); g.fill();
  }
  if (rnd.chance(0.22)) {
    const fc = th.flowers[rnd.int(0, th.flowers.length - 1)];
    const fx = x + rnd.range(8, T - 8);
    g.fillStyle = fc[0];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.beginPath(); g.arc(fx + Math.cos(a) * 2.6, y - 6 + Math.sin(a) * 2.6, 2.2, 0, TAU); g.fill(); }
    g.fillStyle = fc[1]; g.beginPath(); g.arc(fx, y - 6, 1.6, 0, TAU); g.fill();
  }
}

function stoneBody(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const up = lv.isFilled(tx, ty - 1), lf = lv.isFilled(tx - 1, ty), rt = lv.isFilled(tx + 1, ty), dn = lv.isFilled(tx, ty + 1) || ty === lv.rows - 1;
  const rnd = new RNG(tx * 911 + ty * 3571);
  g.fillStyle = th.mortar;
  g.fillRect(x - (lf ? 0.5 : -1), y - (up ? 0.5 : -1), T + (lf ? 0.5 : -1) + (rt ? 0.5 : -1), T + (up ? 0.5 : -1) + (dn ? 0.5 : -1));
  // one or two blocks per tile (staggered rows)
  const split = (ty % 2 === 0) ? [[0, T]] : [[0, T / 2], [T / 2, T]];
  for (const [a, b] of split) {
    const bx = x + a + 1.5, bw = b - a - 3, by = y + 1.5, bh = T - 3;
    const tint = rnd.range(-0.08, 0.08);
    const base = mixHex(th.stone, tint > 0 ? th.stoneHi : th.stoneDark, Math.abs(tint) * 2.5);
    const gr = g.createLinearGradient(bx, by, bx + bw, by + bh);
    gr.addColorStop(0, mixHex(base, th.stoneHi, 0.35)); gr.addColorStop(0.5, base); gr.addColorStop(1, mixHex(base, th.stoneDark, 0.45));
    g.fillStyle = gr; rr(g, bx, by, bw, bh, 5); g.fill();
    g.fillStyle = rgba(th.stoneHi, 0.55); rr(g, bx + 2, by + 1.5, bw - 4, 3, 2); g.fill();
    g.fillStyle = rgba(th.stoneDark, 0.6); rr(g, bx + 2, by + bh - 4, bw - 4, 3, 2); g.fill();
    if (rnd.chance(0.35)) {
      g.strokeStyle = rgba(th.stoneDark, 0.7); g.lineWidth = 1.3;
      let cx = bx + rnd.range(4, bw - 4), cy = by + 3;
      g.beginPath(); g.moveTo(cx, cy);
      for (let i = 0; i < 3; i++) { cx += rnd.range(-6, 6); cy += rnd.range(5, 12); g.lineTo(cx, cy); }
      g.stroke();
    }
    if (rnd.chance(0.08) && bw > 30) {
      g.strokeStyle = rgba(th.stoneDark, 0.55); g.lineWidth = 2;
      const cx = bx + bw / 2, cy = by + bh / 2;
      g.beginPath();
      for (let a2 = 0; a2 < TAU * 2.2; a2 += 0.3) { const rr2 = 2 + a2 * 1.6; g.lineTo(cx + Math.cos(a2) * rr2, cy + Math.sin(a2) * rr2); }
      g.stroke();
    }
  }
}

function stoneMoss(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const rnd = new RNG(tx * 37 + ty * 101);
  const contL = lv.get(tx - 1, ty) === STONE && !lv.isFilled(tx - 1, ty - 1);
  const contR = lv.get(tx + 1, ty) === STONE && !lv.isFilled(tx + 1, ty - 1);
  g.fillStyle = th.stoneMoss;
  g.beginPath();
  const x0 = x - (contL ? 0.5 : 3), x1 = x + T + (contR ? 0.5 : 3);
  g.moveTo(x0, y + 4); g.quadraticCurveTo(x0, y - 2, x0 + 6, y - 2); g.lineTo(x1 - 6, y - 2); g.quadraticCurveTo(x1, y - 2, x1, y + 4);
  for (let i = 4; i >= 0; i--) { const px = x0 + (i / 4) * (x1 - x0); g.lineTo(px, y + 5 + rnd.range(0, 7)); }
  g.closePath(); g.fill();
  g.fillStyle = th.mossTop;
  g.beginPath(); g.ellipse(x + T / 2, y, T / 2 - 4, 2.5, 0, 0, TAU); g.fill();
  if (rnd.chance(0.4)) { g.fillStyle = th.stoneMoss; g.beginPath(); g.ellipse(x + rnd.range(8, T - 8), y + 12 + rnd.range(0, 8), 3, 8, 0, 0, TAU); g.fill(); }
  for (let i = 0; i < 6; i++) {
    const bx = x + rnd.range(0, T), h = rnd.range(3, 8);
    g.fillStyle = i % 2 ? th.blade : th.blade2;
    g.beginPath(); g.moveTo(bx - 1.6, y); g.lineTo(bx + rnd.range(-2, 2), y - h); g.lineTo(bx + 1.6, y); g.fill();
  }
}

function logTile(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const L = lv.get(tx - 1, ty) === LOG, Rt = lv.get(tx + 1, ty) === LOG;
  const rnd = new RNG(tx * 53 + ty * 97);
  const top = y + 1, bot = y + 31, cy = (top + bot) / 2;
  const xa = L ? x - 0.7 : x + 9, xb = Rt ? x + T + 0.7 : x + T - 9;
  const gr = g.createLinearGradient(0, top, 0, bot);
  gr.addColorStop(0, th.logTop); gr.addColorStop(0.45, th.log); gr.addColorStop(1, th.logDark);
  g.fillStyle = gr; g.fillRect(xa, top, xb - xa, bot - top);
  g.strokeStyle = rgba(th.logDark, 0.55); g.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const ly = top + 7 + i * 8 + rnd.range(-1.5, 1.5);
    g.beginPath(); g.moveTo(xa, ly); g.bezierCurveTo(xa + (xb - xa) * 0.3, ly + rnd.range(-3, 3), xa + (xb - xa) * 0.7, ly + rnd.range(-3, 3), xb, ly); g.stroke();
  }
  if (rnd.chance(0.25)) { g.fillStyle = th.logDark; g.beginPath(); g.ellipse(x + rnd.range(12, T - 12), cy + 3, 4, 2.5, 0, 0, TAU); g.fill(); }
  const cap = (cx) => {
    g.fillStyle = th.logDark; g.beginPath(); g.ellipse(cx, cy, 9.5, 15.5, 0, 0, TAU); g.fill();
    g.fillStyle = th.ring; g.beginPath(); g.ellipse(cx, cy, 7.5, 13.5, 0, 0, TAU); g.fill();
    g.strokeStyle = th.ringLine; g.lineWidth = 1.2;
    for (const k of [0.68, 0.42, 0.18]) { g.beginPath(); g.ellipse(cx, cy, 7.5 * k, 13.5 * k, 0, 0, TAU); g.stroke(); }
  };
  if (!L) cap(xa);
  if (!Rt) cap(xb);
  // moss on top
  g.fillStyle = th.moss;
  g.beginPath(); g.moveTo(xa + (L ? 0 : 4), top + 1);
  for (let i = 0; i <= 6; i++) { const px = xa + (L ? 0 : 4) + (i / 6) * ((xb - (Rt ? 0 : 4)) - (xa + (L ? 0 : 4))); g.lineTo(px, top + 3 + hash2(Math.floor(px), ty, 9) * 6); }
  g.lineTo(xb - (Rt ? 0 : 4), top + 1); g.lineTo(xb - (Rt ? 0 : 4), top - 2); g.lineTo(xa + (L ? 0 : 4), top - 2); g.closePath(); g.fill();
  g.fillStyle = th.mossTop; g.fillRect(xa + (L ? 0 : 6), top - 2.5, (xb - (Rt ? 0 : 6)) - (xa + (L ? 0 : 6)), 2);
  if (rnd.chance(0.18)) { const mc = th.mush[0]; P.mushroom(g, x + rnd.range(10, T - 10), top - 1, 7, mc[0], mc[1], !!th.glowMush, tx); }
}

function plankTile(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const L = lv.get(tx - 1, ty) === PLANK, Rt = lv.get(tx + 1, ty) === PLANK;
  const rnd = new RNG(tx * 61 + ty * 13);
  const top = y + 1, bot = y + 17;
  for (let i = 0; i < 3; i++) {
    const px = x + i * 16 + 0.5, pw = 15;
    const gr = g.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, mixHex(th.plank, '#ffffff', 0.15)); gr.addColorStop(1, th.plankDark);
    g.fillStyle = gr; rr(g, px, top + rnd.range(-1, 1), pw, bot - top, 3); g.fill();
    g.fillStyle = rgba('#000000', 0.25); g.beginPath(); g.arc(px + pw / 2, top + 4, 1.3, 0, TAU); g.fill();
  }
  // support beam under ends
  g.fillStyle = th.plankDark;
  g.fillRect(x - (L ? 0.5 : 0), bot - 3, T + (L ? 0.5 : 0) + (Rt ? 0.5 : 0), 4);
  if (!L) { g.fillStyle = th.plankDark; g.fillRect(x + 2, bot, 5, 14); }
  if (!Rt) { g.fillStyle = th.plankDark; g.fillRect(x + T - 7, bot, 5, 14); }
}

function thornTile(g, lv, tx, ty, th) {
  const x = tx * T, y = ty * T;
  const rnd = new RNG(tx * 7 + ty * 13);
  const base = y + T - 10;
  // vine base
  g.strokeStyle = th.thornBase; g.lineWidth = 7;
  g.beginPath(); g.moveTo(x - 2, base + 2); g.bezierCurveTo(x + 14, base - 8, x + 30, base + 8, x + T + 2, base); g.stroke();
  // thorns
  for (let i = 0; i < 5; i++) {
    const bx = x + 4 + i * 10 + rnd.range(-2, 2), h = rnd.range(22, 34), lean = rnd.range(-7, 7);
    const gr = g.createLinearGradient(0, base, 0, base - h);
    gr.addColorStop(0, th.thornBase); gr.addColorStop(0.55, th.thorn); gr.addColorStop(1, th.thornTip);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(bx - 5, base + 2); g.quadraticCurveTo(bx + lean * 0.3, base - h * 0.5, bx + lean, base - h); g.quadraticCurveTo(bx + lean * 0.2 + 2, base - h * 0.45, bx + 5, base + 2); g.closePath(); g.fill();
  }
  g.fillStyle = mixHex(th.thornBase, '#000000', 0.2);
  g.fillRect(x - 0.5, base + 2, T + 1, T - (base - y) - 2 + 0.5);
}
