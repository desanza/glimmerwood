// Menu art for MOYA: The Wild Between. Everything is painted in code and baked once:
// a sunset vista of floating islands (several depth layers, softly blurred for depth of field),
// the mossy cliff Moya stands on, foreground foliage, the stone logo, carved-wood buttons, panels
// and the world-card paintings.
import { bake, addTex, bimg, view, VIEW_W, VIEW_H } from '../engine/view.js';
import { RNG, TAU, rgba, mixHex, clamp } from '../engine/util.js';

export const VW = 1440, VH = 780, OX = 80, OY = 30;   // vista size and overscan around the 1280x720 view
export const SUN = { x: 548, y: 372 };                 // sun position in vista space
const HAZE = '#f0b2c4';

// ---------------------------------------------------------------------------- painter helpers
function puff(g, x, y, r, pal, a = 1, lx = SUN.x, ly = SUN.y) {
  const dx = lx - x, dy = ly - y, d = Math.hypot(dx, dy) || 1;
  const hx = x + (dx / d) * r * 0.42, hy = y + (dy / d) * r * 0.42;
  const gr = g.createRadialGradient(hx, hy, r * 0.05, x, y, r);
  gr.addColorStop(0, rgba(pal.hi, a)); gr.addColorStop(0.42, rgba(pal.mid, a));
  gr.addColorStop(0.82, rgba(pal.sh, a * 0.95)); gr.addColorStop(1, rgba(pal.sh, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function tmp(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
// blur a whole baked canvas in one pass (cheap), keeping its bake info
function blurred(src, px) {
  const c = tmp(src.width, src.height), q = c.getContext('2d');
  q.filter = `blur(${px}px)`; q.drawImage(src, 0, 0);
  c.lw = src.lw; c.lh = src.lh; c.s = src.s; c.ox = src.ox; c.oy = src.oy;
  return c;
}
// A cloud (or tree crown): a solid scalloped silhouette, lit from the sun inside it, so the
// volume reads smoothly instead of as separate bubbles.
function cloud(g, x, y, w, h, seed, pal, a = 1, blur = 2, lx = SUN.x, ly = SUN.y) {
  const R = new RNG(seed), pad = h * 0.9 + 14;
  const cw = w + pad * 2, ch = h * 1.9 + pad * 2;
  const c = tmp(cw, ch), q = c.getContext('2d');
  const cx = cw / 2, base = ch - pad - h * 0.25;
  q.fillStyle = pal.sh;
  const n = Math.round(8 + w / 30), puffs = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), arch = Math.sin(t * Math.PI), r = h * (0.26 + 0.5 * arch) * R.range(0.8, 1.15);
    const px = cx + (t - 0.5) * w, py = base - arch * h * 0.38 + R.range(-3, 5);
    puffs.push([px, py, r]); q.beginPath(); q.arc(px, py, r, 0, TAU); q.fill();
  }
  for (let i = 0; i < n * 0.7; i++) {
    const px = cx + R.range(-0.36, 0.36) * w, r = h * R.range(0.22, 0.42), py = base - R.range(0.25, 0.75) * h;
    puffs.push([px, py, r]); q.beginPath(); q.arc(px, py, r, 0, TAU); q.fill();
  }
  q.beginPath(); q.ellipse(cx, base + h * 0.1, w * 0.5, h * 0.28, 0, 0, TAU); q.fill();
  q.globalCompositeOperation = 'source-atop';
  const dx = lx - x, dy = ly - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const lg = q.createLinearGradient(cx + ux * w * 0.55, base - h * 0.3 + uy * h * 0.9, cx - ux * w * 0.5, base - h * 0.3 - uy * h * 0.9);
  lg.addColorStop(0, rgba(pal.hi, 1)); lg.addColorStop(0.42, rgba(pal.mid, 0.92)); lg.addColorStop(1, rgba(pal.mid, 0));
  q.fillStyle = lg; q.fillRect(0, 0, cw, ch);
  for (const [px, py, r] of puffs) {
    soft(q, px + ux * r * 0.38, py + uy * r * 0.38, r * 0.85, r * 0.85, pal.hi, 0.32);
    soft(q, px - ux * r * 0.55, py - uy * r * 0.55 + r * 0.25, r * 0.75, r * 0.75, pal.sh, 0.3);
  }
  g.save(); g.globalAlpha = a; if (blur) g.filter = `blur(${blur}px)`; g.drawImage(c, x - cx, y - base); g.restore();
}
function soft(g, x, y, rx, ry, color, a) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
}
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function leaf(g, x, y, len, wid, ang, c1, c2, vein) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -wid, len, 0); g.quadraticCurveTo(len * 0.45, wid, 0, 0); g.fill();
  if (vein) { g.strokeStyle = vein; g.lineWidth = Math.max(0.8, wid * 0.07); g.beginPath(); g.moveTo(len * 0.04, 0); g.quadraticCurveTo(len * 0.5, -wid * 0.08, len * 0.94, 0); g.stroke(); }
  g.restore();
}
// old masonry: a lit side, a shadow side, uneven courses with per-block tone and a warm rim
function stone(g, x, y, w, h, C, side, o = {}) {
  const lit = C('#f8d6a6'), base = C('#bf907f'), sh = C('#5f4679');
  const gr = g.createLinearGradient(side < 0 ? x : x + w, 0, side < 0 ? x + w : x, 0);
  gr.addColorStop(0, lit); gr.addColorStop(0.4, base); gr.addColorStop(1, sh);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  const vg = g.createLinearGradient(0, y, 0, y + h); vg.addColorStop(0, rgba('#fff0d0', 0.3)); vg.addColorStop(0.22, rgba('#fff0d0', 0)); vg.addColorStop(1, rgba('#24123e', 0.42));
  g.fillStyle = vg; g.fillRect(x, y, w, h);
  if (!o.plain) {
    const R = new RNG(Math.round(x * 13 + y * 7 + w * 3) + 5), bh = o.bh || 11;
    for (let yy = y, r = 0; yy < y + h - 1; yy += bh, r++) {
      let xx = x - (r % 2 ? bh * 0.9 : 0);
      while (xx < x + w) {
        const bw = bh * R.range(1.4, 2.6), x0 = Math.max(x, xx), x1 = Math.min(x + w, xx + bw), hh = Math.min(bh, y + h - yy);
        if (x1 - x0 > 1.5) {
          g.fillStyle = rgba(R.chance(0.5) ? '#fff2d6' : '#2a1648', R.range(0.03, 0.16)); g.fillRect(x0, yy, x1 - x0, hh);
          if (R.chance(0.12)) { g.fillStyle = rgba(C('#34204e'), 0.5); g.fillRect(x0 + 1, yy + 1, x1 - x0 - 2, hh - 2); }   // a missing block
          g.strokeStyle = rgba(C('#3e2852'), 0.42); g.lineWidth = 1; g.strokeRect(x0 + 0.5, yy + 0.5, x1 - x0 - 1, hh - 1);
          g.strokeStyle = rgba('#fff0d0', 0.22); g.beginPath(); g.moveTo(x0 + 1, yy + 1.2); g.lineTo(x1 - 1, yy + 1.2); g.stroke();
        }
        xx += bw;
      }
    }
  }
  const ex = side < 0 ? x + 0.8 : x + w - 0.8;
  g.strokeStyle = rgba('#fff2c0', 0.75); g.lineWidth = 1.6; g.beginPath(); g.moveTo(ex, y); g.lineTo(ex, y + h); g.stroke();
}
function mossCap(g, x0, x1, y, C, R, s = 1) {
  g.beginPath(); g.moveTo(x0 - 5 * s, y + 2 * s);
  for (let x = x0 - 5 * s; x <= x1 + 5 * s; x += 9 * s) g.lineTo(x, y - 6 * s - R.range(0, 3.5) * s);
  g.lineTo(x1 + 6 * s, y + 3 * s);
  for (let x = x1 + 5 * s; x >= x0 - 5 * s; x -= 13 * s) g.quadraticCurveTo(x - 4 * s, y + R.range(7, 19) * s, x - 13 * s, y + R.range(2, 6) * s);
  g.closePath();
  const gr = g.createLinearGradient(0, y - 9 * s, 0, y + 16 * s);
  gr.addColorStop(0, C('#eef27a')); gr.addColorStop(0.3, C('#93c846')); gr.addColorStop(1, C('#2c5f3e'));
  g.fillStyle = gr; g.fill();
  g.lineCap = 'round';
  for (let x = x0 - 2 * s; x <= x1 + 2 * s; x += 3.2 * s) {
    g.strokeStyle = C(R.chance(0.5) ? '#f2f58a' : '#a9d650'); g.lineWidth = 1.3 * s;
    g.beginPath(); g.moveTo(x, y - 5 * s); g.lineTo(x + R.range(-2.5, 2.5) * s, y - 5 * s - R.range(3, 9) * s); g.stroke();
  }
}

// ---------------------------------------------------------------------------- vista pieces
function tree(g, x, baseY, s, C, R) {
  g.strokeStyle = C('#3a2430'); g.lineWidth = 6 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, baseY); g.quadraticCurveTo(x + 5 * s, baseY - 24 * s, x - 3 * s, baseY - 44 * s); g.stroke();
  g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, baseY - 26 * s); g.lineTo(x + 14 * s, baseY - 44 * s); g.stroke();
  const pal = { hi: C('#f4f08a'), mid: C('#86b84a'), sh: C('#23503f') };
  cloud(g, x - 12 * s, baseY - 42 * s, 44 * s, 26 * s, R.int(1, 999), pal, 1, 0.5);
  cloud(g, x + 12 * s, baseY - 54 * s, 40 * s, 24 * s, R.int(1, 999), pal, 1, 0.5);
}
function fallStrip(g, x, y, w, len, list, C) {
  const gr = g.createLinearGradient(0, y, 0, y + len);
  gr.addColorStop(0, rgba(C('#ffffff'), 0.95)); gr.addColorStop(0.7, rgba(C('#d9f6ff'), 0.65)); gr.addColorStop(1, rgba(C('#ffffff'), 0));
  g.fillStyle = gr; g.fillRect(x - w / 2, y, w, len);
  g.fillStyle = rgba('#9fe6ff', 0.35); g.fillRect(x - w / 2, y, w * 0.28, len * 0.9);
  soft(g, x, y + len * 0.96, w * 2.4, w * 1.1, '#ffffff', 0.8);
  if (list) list.push({ x, y, w, len });
}
function ruinTop(g, x, y, w, C, R, s = 1) {   // moss and a few vines over old stone
  const a0 = x + R.range(0, w * 0.2), a1 = x + w - R.range(0, w * 0.25);
  if (a1 - a0 > 8) mossCap(g, a0, a1, y + 1.5 * s, C, R, 0.42 * s);
  for (let k = 0; k < w / 16; k++) {
    const vx = x + R.range(2, w - 2), vl = R.range(10, 34) * s;
    g.strokeStyle = rgba(C('#4f8a3c'), 0.95); g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(vx, y); g.quadraticCurveTo(vx + R.range(-4, 4), y + vl * 0.6, vx + R.range(-3, 3), y + vl); g.stroke();
  }
}
function ruinArch(g, x, baseY, w, h, C, side, R) {
  const pw = w * 0.24, h2 = h * R.range(0.55, 1);
  stone(g, x - w / 2, baseY - h, pw, h, C, side);
  stone(g, x + w / 2 - pw, baseY - h2, pw, h2, C, side);
  g.save();
  g.beginPath(); g.moveTo(x - w / 2, baseY - h); g.quadraticCurveTo(x, baseY - h - w * 0.5, x + w / 2, baseY - h * 0.98);
  g.lineTo(x + w / 2 - pw, baseY - h * 0.9); g.quadraticCurveTo(x, baseY - h - w * 0.22, x - w / 2 + pw, baseY - h * 0.92); g.closePath(); g.clip();
  stone(g, x - w / 2, baseY - h - w * 0.55, w, w * 0.7, C, side, { bh: 9 });
  g.restore();
  ruinTop(g, x - w / 2, baseY - h - w * 0.2, w, C, R, 0.8);
}
function ruinTower(g, x, baseY, w, h, C, side, R, o = {}) {
  stone(g, x - w / 2, baseY - h, w, h, C, side);
  for (let k = 0; k < 4; k++) if (R.chance(0.75)) stone(g, x - w / 2 + k * (w / 4) + 1, baseY - h - R.range(4, 14), w / 4 - 2, 15, C, side, { plain: true });
  g.fillStyle = C('#2e1c48');
  const wy = baseY - h * 0.68, ww = w * 0.19;
  g.beginPath(); g.moveTo(x - ww, wy + ww * 2.4); g.lineTo(x - ww, wy); g.quadraticCurveTo(x, wy - ww * 1.7, x + ww, wy); g.lineTo(x + ww, wy + ww * 2.4); g.closePath(); g.fill();
  if (o.glow) { g.fillStyle = rgba('#8ff4ff', 0.9); g.fill(); soft(g, x, wy + ww, ww * 4.5, ww * 4.5, '#7ff0ff', 0.55); }
  ruinTop(g, x - w / 2, baseY - h - 2, w, C, R);
  const ao = g.createLinearGradient(0, baseY - h * 0.25, 0, baseY); ao.addColorStop(0, rgba('#22123e', 0)); ao.addColorStop(1, rgba('#22123e', 0.45));
  g.fillStyle = ao; g.fillRect(x - w / 2, baseY - h * 0.25, w, h * 0.25);
}
// a great stone ring with a turquoise vortex, standing on a plinth
function ruinRing(g, x, baseY, w, C, side, R) {
  const ph = w * 0.14; stone(g, x - w * 0.42, baseY - ph, w * 0.84, ph, C, side, { bh: 8 });
  const pr = w * 0.4, py = baseY - ph - pr * 0.98;
  soft(g, x, py, pr * 2.4, pr * 2.4, '#6ff2ff', 0.55);
  const pg = g.createRadialGradient(x, py, 1, x, py, pr); pg.addColorStop(0, '#f2ffff'); pg.addColorStop(0.35, '#7aeaff'); pg.addColorStop(0.8, '#2f9ad8'); pg.addColorStop(1, '#1d4a88');
  g.fillStyle = pg; g.beginPath(); g.arc(x, py, pr * 0.86, 0, TAU); g.fill();
  g.strokeStyle = rgba('#ffffff', 0.7); g.lineWidth = 1.6; g.beginPath();
  for (let a = 0; a < 9; a += 0.2) { const rr2 = (a / 9) * pr * 0.8; g.lineTo(x + Math.cos(a * 1.6) * rr2, py + Math.sin(a * 1.6) * rr2); }
  g.stroke();
  const rg = g.createLinearGradient(x - side * -pr, 0, x + side * -pr, 0);
  rg.addColorStop(0, C('#6f5285')); rg.addColorStop(0.5, C('#c59684')); rg.addColorStop(1, C('#f6d3a4'));
  g.strokeStyle = rg; g.lineWidth = pr * 0.3; g.beginPath(); g.arc(x, py, pr, 0, TAU); g.stroke();
  g.strokeStyle = rgba(C('#4a2f5e'), 0.5); g.lineWidth = 1;
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * pr * 0.86, py + Math.sin(a) * pr * 0.86); g.lineTo(x + Math.cos(a) * pr * 1.14, py + Math.sin(a) * pr * 1.14); g.stroke(); }
  ruinTop(g, x - pr * 0.8, py - pr * 1.12, pr * 1.6, C, R, 0.9);
}
function island(g, o, falls) {
  const R = new RNG(o.seed), f = o.fade || 0;
  const C = (hex) => mixHex(hex, HAZE, f);
  const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, y = o.y, side = o.x > SUN.x ? -1 : 1;
  const n = 16, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, env = Math.pow(Math.sin(t * Math.PI), 0.62);
    const lobe = 0.72 + 0.28 * Math.sin(t * 8.3 + o.seed * 1.7) + R.range(-0.1, 0.1);
    pts.push([x0 + t * o.w, y + 6 + env * o.h * lobe]);
  }
  g.save();
  g.beginPath(); g.moveTo(x0, y - 3); g.lineTo(x1, y - 3);
  for (let i = n; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.clip();
  const body = g.createLinearGradient(0, y, 0, y + o.h);
  body.addColorStop(0, C('#8a5f54')); body.addColorStop(0.4, C('#634466')); body.addColorStop(1, C('#372c5c'));
  g.fillStyle = body; g.fillRect(x0, y - 6, o.w, o.h + 40);
  for (let i = 0; i < o.w / 7; i++) {   // erosion streaks running down the rock
    const ex = R.range(x0, x1), ey = R.range(y, y + o.h * 0.5), el = R.range(20, o.h * 0.6);
    g.strokeStyle = rgba(R.chance(0.6) ? C('#2a1c4a') : C('#c99a86'), R.range(0.15, 0.4)); g.lineWidth = R.range(1, 3);
    g.beginPath(); g.moveTo(ex, ey); g.quadraticCurveTo(ex + R.range(-8, 8), ey + el * 0.5, ex + (o.x - ex) * 0.12, ey + el); g.stroke();
  }
  for (let i = 0; i < o.w / 9; i++) {   // rock facets
    const fx = R.range(x0, x1), fy = R.range(y, y + o.h * 0.9), fw = R.range(12, 38), fh = R.range(16, 58);
    g.fillStyle = rgba(R.chance(0.5) ? C('#e6b092') : C('#33255c'), R.range(0.1, 0.26));
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + fw, fy + R.range(-6, 6)); g.lineTo(fx + fw * 0.6, fy + fh); g.lineTo(fx - fw * 0.1, fy + fh * 0.7); g.closePath(); g.fill();
  }
  g.strokeStyle = rgba(C('#3a2452'), 0.3); g.lineWidth = 1.4;
  for (let k = 1; k < 6; k++) {         // strata
    const yy = y + (k / 6) * o.h * 0.8;
    g.beginPath(); g.moveTo(x0, yy);
    for (let xx = x0; xx <= x1; xx += 18) g.lineTo(xx, yy + Math.sin(xx * 0.05 + k * 2) * 4);
    g.stroke();
  }
  const lx = side < 0 ? x0 : x1, lg = g.createLinearGradient(lx, 0, lx - side * o.w * 0.6, 0);
  lg.addColorStop(0, rgba('#ffc68a', 0.72 * (1 - f * 0.4))); lg.addColorStop(0.5, rgba('#ffc68a', 0.12)); lg.addColorStop(1, rgba('#ffc68a', 0));
  g.fillStyle = lg; g.fillRect(x0, y - 6, o.w, o.h + 40);
  const sx = side < 0 ? x1 : x0, sg = g.createLinearGradient(sx, 0, sx + side * o.w * 0.5, 0);
  sg.addColorStop(0, rgba('#2a1a5e', 0.55 * (1 - f * 0.5))); sg.addColorStop(1, rgba('#2a1a5e', 0));
  g.fillStyle = sg; g.fillRect(x0, y - 6, o.w, o.h + 40);
  const bg = g.createLinearGradient(0, y + o.h * 0.45, 0, y + o.h * 1.05);
  bg.addColorStop(0, rgba(HAZE, 0)); bg.addColorStop(1, rgba(HAZE, 0.6));
  g.fillStyle = bg; g.fillRect(x0, y, o.w, o.h + 40);
  g.restore();
  // waterfalls pour from the rim (drawn before the moss so the lip covers their start)
  for (const wf of o.falls || []) fallStrip(g, x0 + wf[0] * o.w, y + 2, wf[1], wf[2], falls, C);
  // ruins + trees on top
  for (const r of o.ruins || []) {
    const rx = x0 + r.at * o.w;
    if (r.kind === 'arch') ruinArch(g, rx, y, r.w, r.h, C, side, R);
    else if (r.kind === 'tower') ruinTower(g, rx, y, r.w, r.h, C, side, R, r);
    else if (r.kind === 'wall') stone(g, rx - r.w / 2, y - r.h, r.w, r.h, C, side);
    else if (r.kind === 'tree') tree(g, rx, y, r.s || 1, C, R);
    else if (r.kind === 'portal') ruinRing(g, rx, y, r.w, C, side, R);
  }
  // thick moss cap + hanging vines
  mossCap(g, x0, x1, y - 1, C, R, o.moss || 1);
  for (let i = 0; i < o.w / 26; i++) {
    const vx = R.range(x0 + 4, x1 - 4), vl = R.range(14, 58) * (o.moss || 1);
    g.strokeStyle = rgba(C('#4f8a3c'), 0.9); g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(vx, y + 2); g.quadraticCurveTo(vx + R.range(-6, 6), y + vl * 0.6, vx + R.range(-4, 4), y + vl); g.stroke();
  }
}

// ---------------------------------------------------------------------------- vista bakes
// One island (with its ruins, trees and waterfalls) baked into its own tight texture.
function bakeIsland(scene, key, o, scale, blur, fallList) {
  const mh = Math.max(50, ...(o.ruins || []).map((r) => (r.kind === 'tree' ? 90 * (r.s || 1) : r.kind === 'portal' ? r.w * 1.05 : r.h + r.w * 0.6))) + 30;
  const fl = Math.max(0, ...(o.falls || []).map((f) => f[2] * 1.12));
  const bx = o.x - o.w / 2 - 50, by = o.y - mh, bw = o.w + 100, bh = mh + Math.max(o.h * 1.15, fl) + 30;
  const local = [];
  let c = bake(bw, bh, (g) => { g.translate(-bx, -by); island(g, o, local); }, scale);
  if (blur) c = blurred(c, blur);
  addTex(scene, key, c);
  if (fallList) for (const f of local) fallList.push(f);
  return { key, x: bx - OX, y: by - OY };
}

function bakeVista(scene) {
  const out = { mid: [], near: [], falls: [] };

  // sky + sun + the far, hazy layer (clouds and tiny distant islands) in one opaque texture
  const farC = bake(VW, VH, (g) => {
    const far = { hi: '#fff2d6', mid: '#f7a9b6', sh: '#8f72c4' };
    cloud(g, 250, 262, 320, 84, 3, far, 0.95, 1.5); cloud(g, 780, 226, 380, 100, 4, far, 0.95, 1.5); cloud(g, 1190, 300, 340, 92, 5, far, 0.9, 1.5);
    cloud(g, 1020, 440, 300, 74, 6, { hi: '#fff8e0', mid: '#ffc0a8', sh: '#b984ba' }, 0.95, 1.5);
    cloud(g, 400, 452, 260, 62, 7, { hi: '#fffbe6', mid: '#ffd49c', sh: '#d992a8' }, 0.95, 1.5);
    island(g, { x: 700, y: 318, w: 120, h: 90, seed: 31, fade: 0.55, moss: 0.6, ruins: [{ kind: 'tower', at: 0.4, w: 20, h: 46 }, { kind: 'arch', at: 0.72, w: 34, h: 26 }], falls: [[0.3, 5, 90]] });
    island(g, { x: 905, y: 262, w: 90, h: 70, seed: 32, fade: 0.62, moss: 0.5, ruins: [{ kind: 'tower', at: 0.5, w: 16, h: 38 }, { kind: 'tree', at: 0.2, s: 0.5 }] });
    island(g, { x: 1012, y: 150, w: 110, h: 84, seed: 33, fade: 0.6, moss: 0.6, ruins: [{ kind: 'arch', at: 0.35, w: 40, h: 34 }, { kind: 'tower', at: 0.72, w: 22, h: 54 }], falls: [[0.6, 5, 110]] });
    island(g, { x: 420, y: 250, w: 96, h: 70, seed: 34, fade: 0.64, moss: 0.5, ruins: [{ kind: 'arch', at: 0.5, w: 44, h: 30 }, { kind: 'tree', at: 0.85, s: 0.55 }] });
  }, 0.7);
  addTex(scene, 'm_sky', bake(VW, VH, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#232868'); sky.addColorStop(0.2, '#4f3c96'); sky.addColorStop(0.38, '#a2569f');
    sky.addColorStop(0.5, '#ea807c'); sky.addColorStop(0.6, '#ffb870'); sky.addColorStop(0.7, '#ffdfa0'); sky.addColorStop(1, '#f5bfae');
    g.fillStyle = sky; g.fillRect(0, 0, VW, VH);
    const R = new RNG(5);
    for (let i = 0; i < 110; i++) { g.fillStyle = rgba('#ffffff', R.range(0.15, 0.75)); g.beginPath(); g.arc(R.range(0, VW), R.range(0, VH * 0.3), R.range(0.5, 1.6), 0, TAU); g.fill(); }
    const glow = g.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, 720);
    glow.addColorStop(0, 'rgba(255,252,226,1)'); glow.addColorStop(0.035, 'rgba(255,240,180,0.96)'); glow.addColorStop(0.1, 'rgba(255,206,128,0.62)');
    glow.addColorStop(0.3, 'rgba(255,150,116,0.28)'); glow.addColorStop(0.65, 'rgba(240,110,150,0.1)'); glow.addColorStop(1, 'rgba(240,110,150,0)');
    g.fillStyle = glow; g.fillRect(0, 0, VW, VH);
    // long streaky clouds high up, catching the last light
    const st = tmp(VW, 380), q = st.getContext('2d');
    for (let i = 0; i < 18; i++) {
      const x = R.range(-80, VW + 80), y = R.range(40, 340), w = R.range(170, 440);
      soft(q, x, y, w, R.range(9, 20), i % 3 ? '#ff9fb0' : '#ffd9a0', R.range(0.3, 0.55));
      soft(q, x + w * 0.2, y - 9, w * 0.7, 8, '#7a5cc0', 0.28);
    }
    g.save(); g.filter = 'blur(5px)'; g.drawImage(st, 0, 0); g.restore();
    g.save(); g.filter = 'blur(2px)'; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(farC, 0, 0); g.restore();
    // horizon haze
    const hz = g.createLinearGradient(0, 330, 0, 620); hz.addColorStop(0, rgba('#ffd0a8', 0)); hz.addColorStop(0.6, rgba('#ffc9b4', 0.4)); hz.addColorStop(1, rgba('#f7b6c8', 0.55));
    g.fillStyle = hz; g.fillRect(0, 330, VW, 450);
  }, 0.7));

  // mid layer: big ruined islands, slightly soft
  out.mid.push(bakeIsland(scene, 'm_mid_a', { x: 1085, y: 528, w: 250, h: 190, seed: 11, fade: 0.2, ruins: [{ kind: 'tree', at: 0.14, s: 0.9 }, { kind: 'arch', at: 0.42, w: 62, h: 46 }, { kind: 'wall', at: 0.7, w: 46, h: 22 }, { kind: 'tree', at: 0.9, s: 0.8 }], falls: [[0.56, 13, 200]] }, 0.9, 0.8));
  out.mid.push(bakeIsland(scene, 'm_mid_b', { x: 205, y: 356, w: 300, h: 150, seed: 15, fade: 0.26, ruins: [{ kind: 'tower', at: 0.2, w: 36, h: 84 }, { kind: 'arch', at: 0.5, w: 70, h: 56 }, { kind: 'arch', at: 0.78, w: 54, h: 40 }, { kind: 'tree', at: 0.94, s: 0.8 }], falls: [[0.66, 9, 170]] }, 0.9, 0.9));
  out.mid.push(bakeIsland(scene, 'm_mid_c', { x: 648, y: 470, w: 150, h: 104, seed: 16, fade: 0.32, ruins: [{ kind: 'arch', at: 0.36, w: 50, h: 36 }, { kind: 'tower', at: 0.72, w: 26, h: 54 }], falls: [[0.2, 7, 130]] }, 0.9, 1.1));

  // near layer: the temple island with the glowing ring, crisp
  out.near.push(bakeIsland(scene, 'm_near_a', {
    x: 1252, y: 296, w: 340, h: 236, seed: 21, fade: 0.04, moss: 1.3,
    ruins: [{ kind: 'tree', at: 0.05, s: 1.15 }, { kind: 'tower', at: 0.2, w: 52, h: 150 }, { kind: 'wall', at: 0.39, w: 70, h: 54 }, { kind: 'arch', at: 0.39, w: 62, h: 98 },
      { kind: 'portal', at: 0.66, w: 118 }, { kind: 'tower', at: 0.9, w: 40, h: 92, glow: true }, { kind: 'tree', at: 0.99, s: 1.0 }],
    falls: [[0.3, 16, 250], [0.84, 10, 190]],
  }, 1, 0, out.falls));
  out.near.push(bakeIsland(scene, 'm_near_b', { x: 1335, y: 642, w: 300, h: 170, seed: 23, fade: 0.08, moss: 1.2, ruins: [{ kind: 'tree', at: 0.12, s: 1.2 }, { kind: 'arch', at: 0.4, w: 84, h: 62 }, { kind: 'tower', at: 0.7, w: 44, h: 92 }, { kind: 'tree', at: 0.92, s: 1.1 }], falls: [[0.26, 18, 150]] }, 1, 0, out.falls));

  // sea of clouds (two drifting, wrapping bands)
  const sea = (key, seed, pal, a) => {
    let c = bake(1600, 290, (g) => {
      const R = new RNG(seed);
      for (let x = -40; x < 1600 + 80; x += 92) {
        const yy = 160 + R.range(-26, 26), ww = R.range(200, 290), hh = R.range(72, 112), sd = R.int(1, 999);
        cloud(g, x, yy, ww, hh, sd, pal, a, 0, 548 - OX + 300, -400);
        if (x < 130) cloud(g, x + 1600, yy, ww, hh, sd, pal, a, 0, 548 - OX + 300, -400);
      }
      const gr = g.createLinearGradient(0, 150, 0, 290); gr.addColorStop(0, rgba(pal.mid, 0)); gr.addColorStop(0.45, rgba(pal.mid, a)); gr.addColorStop(1, rgba(pal.sh, a));
      g.fillStyle = gr; g.fillRect(0, 150, 1600, 140);
    }, 0.7);
    c = blurred(c, 2.2); addTex(scene, key, c);
  };
  sea('m_sea_back', 41, { hi: '#fff0d8', mid: '#f4acc0', sh: '#8e72c2' }, 0.96);
  sea('m_sea_front', 42, { hi: '#fff9ee', mid: '#ffcdc4', sh: '#aa86cc' }, 1);

  // single drifting clouds
  [['m_cloud1', 300, 110, 51], ['m_cloud2', 220, 84, 52]].forEach(([key, w, h, seed]) => {
    const c = bake(w + 140, h * 2 + 120, (g) => cloud(g, (w + 140) / 2, h * 1.5 + 40, w, h, seed, { hi: '#fff8e2', mid: '#ffc0ae', sh: '#9d7ac6' }, 0.96, 1.4, 300, 600), 0.8);
    c.ox = (w + 140) / 2; c.oy = h + 60; addTex(scene, key, c);
  });

  // god ray, falling-water strip, glowing butterfly
  let c = bake(260, 900, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 900); gr.addColorStop(0, 'rgba(255,232,180,0.5)'); gr.addColorStop(1, 'rgba(255,232,180,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(122, 0); g.lineTo(138, 0); g.lineTo(260, 900); g.lineTo(0, 900); g.closePath(); g.fill();
  }, 0.35);
  c = blurred(c, 5); c.ox = 130; c.oy = 0; addTex(scene, 'm_ray', c);
  c = bake(32, 128, (g) => {
    const R = new RNG(9);
    for (let i = 0; i < 26; i++) { const x = R.range(2, 30), y = R.range(0, 128), l = R.range(18, 54); g.fillStyle = rgba('#ffffff', R.range(0.25, 0.8)); g.fillRect(x, y, R.range(1, 2.6), l); if (y + l > 128) g.fillRect(x, y - 128, 2, l); }
  }, 1);
  addTex(scene, 'm_fall', c);
  c = bake(48, 40, (g) => {
    g.translate(24, 22);
    soft(g, 0, 0, 22, 18, '#6ff6ff', 0.5);
    for (const sgn of [-1, 1]) { g.save(); g.scale(sgn, 1); leaf(g, 1, 0, 19, 8, -0.75, '#f2ffff', '#62e2ff'); leaf(g, 1, 1, 13, 6, 0.5, '#d2fbff', '#48c8f0'); g.restore(); }
  }, 2);
  c.ox = 24; c.oy = 22; addTex(scene, 'm_bfly', c);
  return out;
}

// ---------------------------------------------------------------------------- cliff + foreground
function bakeCliff(scene) {
  const W = 620, H = 330;
  const c = bake(W, H, (g) => {
    const R = new RNG(77);
    // rock mass: big weathered blocks, lit by the sun from the right, cool shade on the left
    const rockPath = () => { g.beginPath(); g.moveTo(-10, 64); g.lineTo(380, 60); g.quadraticCurveTo(486, 58, 522, 76); g.quadraticCurveTo(556, 108, 520, 150); g.quadraticCurveTo(468, 198, 430, 250); g.lineTo(396, H + 10); g.lineTo(-10, H + 10); g.closePath(); };
    g.save(); rockPath(); g.clip();
    g.fillStyle = '#231c3c'; g.fillRect(-10, 50, W, H);
    for (let row = 0; row < 5; row++) {
      let x = -30 - (row % 2) * 44;
      const rh = 58;
      while (x < 570) {
        const w = R.range(88, 150), y = 62 + row * rh + R.range(-5, 5), h = rh - 4 + R.range(-4, 6);
        const gr = g.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, '#54486c'); gr.addColorStop(0.55, '#74627e'); gr.addColorStop(1, '#a98a88');
        g.fillStyle = gr; rr(g, x, y, w - 6, h - 6, 12); g.fill();
        const hl = g.createLinearGradient(0, y, 0, y + h); hl.addColorStop(0, 'rgba(255,220,180,0.55)'); hl.addColorStop(0.2, 'rgba(255,220,180,0)'); hl.addColorStop(1, 'rgba(18,10,40,0.6)');
        g.fillStyle = hl; rr(g, x, y, w - 6, h - 6, 12); g.fill();
        for (let k = 0; k < 14; k++) { g.fillStyle = rgba(R.chance(0.5) ? '#ffffff' : '#140a2a', R.range(0.04, 0.1)); g.beginPath(); g.ellipse(x + R.range(8, w - 14), y + R.range(8, h - 14), R.range(2, 9), R.range(1.5, 5), R.range(0, 3), 0, TAU); g.fill(); }
        if (R.chance(0.6)) { g.strokeStyle = 'rgba(22,12,44,0.6)'; g.lineWidth = 1.6; g.beginPath(); const cx = x + R.range(20, w - 30), cy = y + 5; g.moveTo(cx, cy); g.lineTo(cx + R.range(-8, 8), cy + h * 0.4); g.lineTo(cx + R.range(-14, 14), cy + h * 0.75); g.stroke(); }
        x += w;
      }
    }
    const rim = g.createLinearGradient(545, 0, 400, 0); rim.addColorStop(0, 'rgba(255,190,120,0.8)'); rim.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = rim; g.fillRect(380, 50, 190, H);
    const shade = g.createLinearGradient(0, 0, 340, 0); shade.addColorStop(0, 'rgba(18,12,48,0.72)'); shade.addColorStop(1, 'rgba(18,12,48,0)');
    g.fillStyle = shade; g.fillRect(-10, 50, 360, H);
    const down = g.createLinearGradient(0, 140, 0, H); down.addColorStop(0, 'rgba(16,10,38,0)'); down.addColorStop(1, 'rgba(16,10,38,0.8)');
    g.fillStyle = down; g.fillRect(-10, 140, W, H);
    g.restore();
    // moss carpet on top, draping over the edge
    g.beginPath(); g.moveTo(-10, 78); g.lineTo(-10, 50); g.quadraticCurveTo(260, 40, 500, 58); g.quadraticCurveTo(548, 70, 536, 96);
    for (let x = 524; x > -10; x -= 26) g.quadraticCurveTo(x - 8, 92 + R.range(8, 40), x - 26, 78 + R.range(0, 8));
    g.closePath();
    const mg = g.createLinearGradient(0, 44, 0, 120); mg.addColorStop(0, '#dfe96a'); mg.addColorStop(0.22, '#86b944'); mg.addColorStop(0.6, '#3f7a3e'); mg.addColorStop(1, '#234a36');
    g.fillStyle = mg; g.fill();
    g.save(); g.clip();
    const sunSide = g.createLinearGradient(540, 0, 250, 0); sunSide.addColorStop(0, 'rgba(255,240,150,0.6)'); sunSide.addColorStop(1, 'rgba(255,240,150,0)');
    g.fillStyle = sunSide; g.fillRect(240, 30, 320, 110);
    for (let i = 0; i < 260; i++) { g.fillStyle = rgba(R.chance(0.5) ? '#f4f890' : '#1f4a34', R.range(0.1, 0.3)); g.beginPath(); g.ellipse(R.range(0, 540), R.range(46, 118), R.range(2, 7), R.range(1.5, 4), 0, 0, TAU); g.fill(); }
    g.restore();
    g.lineCap = 'round';
    for (let x = -4; x < 532; x += 2.6) {   // grass blades along the top
      const t = clamp(x / 530, 0, 1), y0 = 52 - Math.sin(t * Math.PI) * 9 + (t > 0.93 ? (t - 0.93) * 200 : 0);
      g.strokeStyle = mixHex('#7fb548', '#f6f58e', R.range(0, 1) * (0.3 + t * 0.7)); g.lineWidth = R.range(1.2, 2.2);
      g.beginPath(); g.moveTo(x, y0 + 3); g.quadraticCurveTo(x + R.range(-3, 3), y0 - R.range(4, 9), x + R.range(-5, 6), y0 - R.range(8, 20)); g.stroke();
    }
    for (let i = 0; i < 18; i++) {           // hanging vines with leaves
      const vx = R.range(20, 524), vl = R.range(40, 150);
      g.strokeStyle = 'rgba(64,120,58,0.95)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(vx, 96); g.quadraticCurveTo(vx + R.range(-10, 10), 96 + vl * 0.6, vx + R.range(-6, 6), 96 + vl); g.stroke();
      for (let k = 0.2; k < 1.02; k += 0.2) leaf(g, vx + R.range(-3, 3), 96 + vl * k, 10, 4.5, R.range(0.4, 2.6), '#b4dc5c', '#3f7a3c');
    }
    for (let i = 0; i < 12; i++) {           // ferns
      const fx = R.range(8, 500), fy = 52 + R.range(-3, 4);
      for (let k = -3; k <= 3; k++) leaf(g, fx, fy, R.range(18, 34), 4.5, -Math.PI / 2 + k * 0.36 + R.range(-0.1, 0.1), '#eef48c', '#4f8f3c', 'rgba(40,90,50,0.6)');
    }
    for (let i = 0; i < 10; i++) {           // small flowers
      const fx = R.range(20, 500), fy = 46 + R.range(-8, 4), col = R.pick(['#ff7ad0', '#ffd27a', '#ffffff', '#c59cff']);
      g.strokeStyle = '#4f8f3c'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + R.range(-2, 2), fy + 10); g.stroke();
      for (let k = 0; k < 5; k++) { g.fillStyle = col; g.beginPath(); g.ellipse(fx + Math.cos(k * 1.257) * 3, fy + Math.sin(k * 1.257) * 3, 2.5, 2.5, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#ffe36a'; g.beginPath(); g.arc(fx, fy, 1.7, 0, TAU); g.fill();
    }
  }, view.artScale);
  c.ox = 0; c.oy = 58; addTex(scene, 'm_cliff', c);
}

function shadeBottom(c) {
  const q = c.getContext('2d');
  q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop';
  const gr = q.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, 'rgba(22,10,44,0.12)'); gr.addColorStop(1, 'rgba(22,10,44,0.62)');
  q.fillStyle = gr; q.fillRect(0, 0, c.width, c.height); q.restore();
}

function bakeForeground(scene) {
  // top-left: old tree trunk and a branch reaching over the sky, leaves backlit by the sun
  let c = bake(820, 520, (g) => {
    const R = new RNG(88);
    const bark = g.createLinearGradient(0, 0, 150, 0); bark.addColorStop(0, '#150d20'); bark.addColorStop(0.7, '#33202c'); bark.addColorStop(1, '#8a5234');
    g.fillStyle = bark;
    g.beginPath(); g.moveTo(-10, -10); g.lineTo(150, -10); g.quadraticCurveTo(118, 150, 132, 300); g.quadraticCurveTo(140, 420, 96, 520); g.lineTo(-10, 520); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(12,6,20,0.6)'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { const x = 10 + i * 13; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x - 12 + R.range(-4, 4), 250, x - 30, 520); g.stroke(); }
    const br = g.createLinearGradient(0, 0, 0, 120); br.addColorStop(0, '#22152a'); br.addColorStop(1, '#6a3e2c');
    g.fillStyle = br;
    g.beginPath(); g.moveTo(120, 20); g.quadraticCurveTo(330, 30, 520, 90); g.quadraticCurveTo(640, 120, 760, 96); g.lineTo(762, 108); g.quadraticCurveTo(640, 140, 510, 114); g.quadraticCurveTo(320, 72, 126, 96); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,170,96,0.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(140, 92); g.quadraticCurveTo(330, 70, 512, 112); g.quadraticCurveTo(640, 138, 760, 106); g.stroke();
    for (let i = 0; i < 170; i++) {   // leaves: dark in the crown, glowing gold-green toward the sun
      const t = R.next(), x = 50 + t * 730 + R.range(-30, 30), y = R.range(-14, 56) + t * 70 + R.range(0, 90) * (0.4 + t * 0.6);
      const lit = clamp((x - 320) / 400, 0, 1) * R.range(0.3, 1);
      leaf(g, x, y, R.range(26, 48), R.range(8, 14), R.range(0.5, 2.4), mixHex('#1c3a2c', '#dbe45c', lit), mixHex('#102624', '#6fa63c', lit), mixHex('#0c1e1e', '#f7f0a0', lit));
    }
    for (let i = 0; i < 9; i++) {     // hanging strands
      const x = 180 + i * 62 + R.range(-14, 14), y0 = 80 + i * 6, l = R.range(70, 190);
      g.strokeStyle = 'rgba(44,72,44,0.95)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + R.range(-14, 14), y0 + l * 0.6, x + R.range(-8, 8), y0 + l); g.stroke();
      for (let k = 0.2; k < 1.05; k += 0.16) { const lit = clamp((x - 270) / 420, 0, 1); leaf(g, x + R.range(-4, 4), y0 + l * k, 15, 6, R.range(0.6, 2.5), mixHex('#24482f', '#e4ea6a', lit), mixHex('#16302a', '#7fb246', lit)); }
    }
  }, 0.9);
  c = blurred(c, 1.3); c.ox = 0; c.oy = 0; addTex(scene, 'm_fg_tree', c);

  // big dark leaves with a thin warm rim: they frame the picture without stealing attention
  const bigLeaves = (g, cx, cy, n, R, tone) => {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + R.range(-1.25, 1.25), len = R.range(170, 300), wid = R.range(46, 80);
      const lit = R.range(0, 1) * tone;
      leaf(g, cx + R.range(-70, 70), cy + R.range(-10, 30), len, wid, a, mixHex('#12303a', '#7fae48', lit), mixHex('#0a1c2a', '#2f6f3e', lit), mixHex('#0a1a24', '#d9e886', lit * 0.9));
    }
  };
  const bloom = (g, x, y, s, R) => {
    for (const [len, c0, c1, c2, off] of [[50, '#4f1266', '#b426a4', '#f06ad0', 0.22], [38, '#7a1a8a', '#e23ab8', '#ffb0ea', 0]]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + off + R.range(-0.1, 0.1);
        g.save(); g.translate(x, y); g.rotate(a);
        const gr = g.createLinearGradient(0, 0, len * s, 0); gr.addColorStop(0, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, c2);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.3 * s, -len * 0.42 * s, len * 0.8 * s, -len * 0.3 * s, len * s, 0); g.bezierCurveTo(len * 0.8 * s, len * 0.3 * s, len * 0.3 * s, len * 0.42 * s, 0, 0); g.fill();
        g.restore();
      }
    }
    const cg = g.createRadialGradient(x, y, 1, x, y, 11 * s); cg.addColorStop(0, '#fff6b0'); cg.addColorStop(1, '#ff8a1a');
    g.fillStyle = cg; g.beginPath(); g.arc(x, y, 9 * s, 0, TAU); g.fill();
  };
  c = bake(620, 340, (g) => {
    const R = new RNG(91);
    bigLeaves(g, 120, 360, 9, R, 0.3); bigLeaves(g, 400, 384, 6, R, 0.45);
    bloom(g, 92, 206, 1.45, R); bloom(g, 240, 268, 1.0, R); bloom(g, 430, 296, 0.75, R);
  }, 0.75);
  shadeBottom(c); c = blurred(c, 2.4); c.ox = 0; c.oy = 340; addTex(scene, 'm_fg_left', c);
  c = bake(520, 320, (g) => {
    const R = new RNG(92);
    bigLeaves(g, 380, 350, 9, R, 0.8); bigLeaves(g, 150, 384, 4, R, 0.5);
    bloom(g, 118, 270, 0.85, R);
  }, 0.75);
  shadeBottom(c); c = blurred(c, 2.8); c.ox = 520; c.oy = 320; addTex(scene, 'm_fg_right', c);
}

// ---------------------------------------------------------------------------- the Vista
// Builds the layered scene and animates it: drifting clouds, falling water, god rays, butterflies,
// plus a slow camera sway and a little pointer parallax.
export class Vista {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.low = !!opts.low;
    Vista.prepare(scene);
    const art = Vista.art;
    this.items = [];   // { obj, x, y, p }  p = parallax factor
    const add = (obj, x, y, p, depth) => { obj.setDepth(depth); this.items.push({ obj, x, y, p }); return obj; };
    const img = (key, x, y, p, depth) => add(bimg(scene, x, y, key), x, y, p, depth);

    img('m_sky', -OX, -OY, 0.0, 0);
    this.rays = [];
    if (!this.low) for (const [rot, a] of [[-1.12, 0.34], [-0.8, 0.26], [-1.42, 0.24], [-0.5, 0.18], [-1.75, 0.16]]) {
      const r = img('m_ray', SUN.x - OX, SUN.y - OY, 0.01, 1).setBlendMode('ADD').setRotation(rot).setAlpha(a);
      r.setScale(r.baseScale * 0.95); this.rays.push({ r, a, rot });
    }
    this.seaBack = [0, 1].map((k) => img('m_sea_back', -OX + k * 1600, 420, 0.05, 3));
    this.drift = [
      { o: img('m_cloud1', 300, 150, 0.04, 3), x: 300, y: 150, sp: 7 },
      { o: img('m_cloud2', 980, 96, 0.04, 3), x: 980, y: 96, sp: 5 },
      { o: img('m_cloud2', 700, 330, 0.05, 3).setAlpha(0.85), x: 700, y: 330, sp: 9 },
    ];
    for (const m of art.mid) img(m.key, m.x, m.y, 0.07, 4);
    this.seaFront = [0, 1].map((k) => img('m_sea_front', -OX + k * 1600, 512, 0.09, 5));
    for (const m of art.near) img(m.key, m.x, m.y, 0.12, 6);
    // moving water over the painted falls of the near islands
    this.water = [];
    for (const f of art.falls) {
      const ts = scene.add.tileSprite(f.x - OX, f.y - OY, f.w, f.len * 0.92, 'm_fall').setOrigin(0.5, 0).setAlpha(0.7).setBlendMode('ADD');
      ts.tileScaleX = f.w / 32;
      add(ts, f.x - OX, f.y - OY, 0.12, 7);
      const mist = add(bimg(scene, f.x - OX, f.y - OY + f.len * 0.95, 'glowWhite'), f.x - OX, f.y - OY + f.len * 0.95, 0.12, 7);
      mist.setScale(mist.baseScale * (f.w / 9), mist.baseScale * (f.w / 16));
      this.water.push({ ts, mist, ph: f.x });
    }
    // butterflies
    this.bflies = [];
    const nb = this.low ? 3 : 7;
    for (let i = 0; i < nb; i++) {
      const o = bimg(scene, 0, 0, 'm_bfly').setDepth(12).setBlendMode('ADD');
      this.bflies.push({ o, cx: 120 + Math.random() * 1040, cy: 180 + Math.random() * 380, rx: 60 + Math.random() * 120, ry: 30 + Math.random() * 60, sp: 0.25 + Math.random() * 0.35, ph: Math.random() * 6, s: 0.55 + Math.random() * 0.6 });
    }
    if (opts.cliff !== false) this.cliff = img('m_cliff', -40, 470, 0.22, 20);
    if (opts.foreground !== false) {
      img('m_fg_tree', -70, -34, 0.34, 40);
      img('m_fg_left', -70, VIEW_H + 44, 0.42, 41);
      img('m_fg_right', VIEW_W + 76, VIEW_H + 40, 0.42, 41);
    }
    // falling leaves
    if (scene.textures.exists('leafOrange')) {
      this.leaves = scene.add.particles(0, 0, 'leafOrange', {
        x: { min: 0, max: VIEW_W + 300 }, y: -30, lifespan: 9000, speedX: { min: -70, max: -20 }, speedY: { min: 30, max: 70 },
        rotate: { start: 0, end: 500 }, scale: { start: 0.55, end: 0.45 }, alpha: { start: 0.9, end: 0.5 }, frequency: this.low ? 1500 : 650, quantity: 1,
        tint: [0xffe08a, 0xff9a5a, 0xbfe07a],
      }).setDepth(42);
    }
    if (opts.dim) this.dimRect = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + 200, VIEW_H + 100, 0x140a24, opts.dim).setDepth(45);
    this.px = 0; this.py = 0;
    this.update(0, 0);
  }

  setRays(on) { for (const r of this.rays) r.r.setVisible(on); }

  // bake the vista textures once (Boot does this behind the loading screen)
  static prepare(scene) {
    if (scene.textures.exists('m_sky') && Vista.art) return;
    Vista.art = bakeVista(scene);
    bakeCliff(scene); bakeForeground(scene);
  }

  // where things placed in the scene should sit for a parallax factor p
  offset(p) { return { x: this.px * p, y: this.py * p }; }

  update(t, dt) {
    const s = this.scene, ptr = s.input.activePointer;
    const mx = ptr && ptr.x ? (ptr.x / s.scale.width - 0.5) : 0, my = ptr && ptr.y ? (ptr.y / s.scale.height - 0.5) : 0;
    const tx = Math.sin(t * 0.13) * 46 - mx * 70, ty = Math.sin(t * 0.17 + 1) * 14 - my * 30;
    const k = 1 - Math.exp(-dt * 3);
    this.px += (tx - this.px) * (dt ? k : 1); this.py += (ty - this.py) * (dt ? k : 1);
    for (const it of this.items) it.obj.setPosition(it.x + this.px * it.p, it.y + this.py * it.p);
    const wrapSea = (arr, speed, y, p) => arr.forEach((o, i) => {
      const off = ((t * speed) % 1600 + 1600) % 1600;
      o.setPosition(-OX - off + i * 1600 + this.px * p, y + this.py * p + Math.sin(t * 0.3 + i) * 3);
    });
    wrapSea(this.seaBack, 5, 420, 0.05); wrapSea(this.seaFront, 9, 512, 0.09);
    for (const d of this.drift) {
      const x = ((d.x + t * d.sp + 300) % (VIEW_W + 600)) - 300;
      d.o.setPosition(x + this.px * 0.04, d.y + Math.sin(t * 0.2 + d.x) * 4 + this.py * 0.04);
    }
    for (const w of this.water) { w.ts.tilePositionY = -t * 150; w.mist.setAlpha(0.5 + 0.2 * Math.sin(t * 2.4 + w.ph)); }
    this.rays.forEach((r, i) => { r.r.setAlpha(r.a * (0.7 + 0.3 * Math.sin(t * 0.5 + i * 1.9))); r.r.setRotation(r.rot + Math.sin(t * 0.11 + i) * 0.03); });
    for (const b of this.bflies) {
      const a = t * b.sp + b.ph;
      const x = b.cx + Math.cos(a) * b.rx + Math.sin(a * 2.3) * 18, y = b.cy + Math.sin(a * 1.3) * b.ry + Math.sin(t * 3 + b.ph) * 5;
      b.o.setPosition(x + this.px * 0.2, y + this.py * 0.2);
      b.o.setScale(b.o.baseScale * b.s * (0.25 + 0.75 * Math.abs(Math.sin(t * 9 + b.ph))), b.o.baseScale * b.s);
      b.o.setFlipX(Math.sin(a) > 0); b.o.setAlpha(0.65 + 0.35 * Math.sin(t * 2 + b.ph));
    }
  }
}

// ============================================================================ UI art
const WOOD = { hi: '#a5713e', mid: '#7a4f2b', lo: '#52311a', dark: '#2a160a', line: '#3a2010' };
export const LOGO = { w: 700, h: 372, ax: 350, ay: 186, o: { x: 306, y: 150, r: 40 } };   // logo size, anchor, centre of the O

function grain(g, x, y, w, h, R, a = 0.22) {
  g.lineCap = 'round';
  for (let i = 0; i < h / 5; i++) {
    const yy = y + R.range(2, h - 2), x0 = x + R.range(0, w * 0.5), len = R.range(w * 0.2, w * 0.7);
    g.strokeStyle = rgba(R.chance(0.6) ? '#1e0f04' : '#f3c890', R.range(a * 0.4, a)); g.lineWidth = R.range(0.8, 1.8);
    g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + len * 0.3, yy + R.range(-2, 2), x0 + len * 0.6, yy + R.range(-2, 2), x0 + len, yy + R.range(-1.5, 1.5)); g.stroke();
  }
}
function leafPair(g, x, y, s, ang, R) {
  const n = 2 + (R.chance(0.5) ? 1 : 0);
  for (let i = 0; i < n; i++) leaf(g, x, y, R.range(20, 30) * s, R.range(8, 11) * s, ang + (i - (n - 1) / 2) * 0.75 + R.range(-0.12, 0.12), '#d9f26a', '#4f9a3a', 'rgba(40,96,48,0.7)');
}
// hand-cut plank outline with slightly pointed ends
function plankPath(g, w, h, R, point = 7) {
  const pts = [];
  const step = 34;
  pts.push([point + 3, 0]);
  for (let x = point + step; x < w - point - 6; x += step) pts.push([x, R.range(-1.4, 1.4)]);
  pts.push([w - point - 3, 0]); pts.push([w, h * R.range(0.42, 0.58)]); pts.push([w - point - 3, h]);
  for (let x = w - point - step; x > point + 6; x -= step) pts.push([x, h + R.range(-1.4, 1.4)]);
  pts.push([point + 3, h]); pts.push([0, h * R.range(0.42, 0.58)]);
  g.beginPath();
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p[0], p[1], mx, my); });
  const p0 = pts[0], p1 = pts[1]; g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
  g.closePath();
}
// kind: 'wood' | 'gold' (primary) | 'dark'
export function plankTex(scene, w, h, kind = 'wood', hot = false) {
  const key = `m_pl_${kind}_${w}x${h}_${hot ? 1 : 0}`;
  if (scene.textures.exists(key)) return key;
  const pad = 22, S = Math.max(2, view.artScale);
  const c = bake(w + pad * 2, h + pad * 2 + 8, (g) => {
    const R = new RNG(w * 7 + h * 3 + (kind === 'gold' ? 5 : 1));
    g.translate(pad, pad);
    // soft drop shadow
    const R2 = () => new RNG(w * 7 + h * 3 + 11);
    g.save(); g.translate(0, 9); g.filter = 'blur(6px)'; plankPath(g, w, h, R2()); g.fillStyle = 'rgba(10,4,20,0.5)'; g.fill(); g.restore();
    if (hot) { g.save(); g.shadowColor = kind === 'gold' ? '#fff0a0' : '#ffc45a'; g.shadowBlur = 20; plankPath(g, w, h, R2()); g.strokeStyle = kind === 'gold' ? '#fff3b0' : '#ffd070'; g.lineWidth = 6; g.stroke(); g.stroke(); g.restore(); }
    // thickness (darker copy below)
    g.save(); g.translate(0, 6); plankPath(g, w, h, R2()); g.fillStyle = kind === 'gold' ? '#8a3f0e' : '#2e1a0c'; g.fill(); g.restore();
    plankPath(g, w, h, R2());
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (kind === 'gold') { gr.addColorStop(0, hot ? '#fff08a' : '#ffd866'); gr.addColorStop(0.5, hot ? '#ffc23a' : '#ffad2e'); gr.addColorStop(1, hot ? '#f08a1c' : '#e0761a'); }
    else if (kind === 'dark') { gr.addColorStop(0, hot ? '#6a4630' : '#4a3020'); gr.addColorStop(1, hot ? '#402618' : '#2a180e'); }
    else { gr.addColorStop(0, hot ? '#b07a44' : '#8f5f34'); gr.addColorStop(0.5, hot ? '#8f5f33' : '#74492a'); gr.addColorStop(1, hot ? '#6e4424' : '#55331b'); }
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    grain(g, 0, 0, w, h, R, kind === 'gold' ? 0.16 : 0.26);
    const top = g.createLinearGradient(0, 0, 0, h * 0.45); top.addColorStop(0, rgba('#fff2c8', kind === 'gold' ? 0.55 : 0.3)); top.addColorStop(1, rgba('#fff2c8', 0));
    g.fillStyle = top; g.fillRect(0, 0, w, h * 0.45);
    const bot = g.createLinearGradient(0, h * 0.6, 0, h); bot.addColorStop(0, 'rgba(30,10,0,0)'); bot.addColorStop(1, 'rgba(30,10,0,0.35)');
    g.fillStyle = bot; g.fillRect(0, h * 0.6, w, h * 0.4);
    // knots
    for (let k = 0; k < 2; k++) { const kx = R.range(w * 0.15, w * 0.85), ky = R.range(h * 0.3, h * 0.7); g.strokeStyle = 'rgba(40,20,6,0.3)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx, ky, R.range(4, 8), R.range(2, 4), 0, 0, TAU); g.stroke(); }
    g.restore();
    plankPath(g, w, h, R2()); g.strokeStyle = kind === 'gold' ? '#7a3408' : WOOD.dark; g.lineWidth = 2.6; g.stroke();
    g.save(); g.translate(0, 2.2); plankPath(g, w - 0, h - 5, R2()); g.strokeStyle = rgba('#ffe6b0', kind === 'gold' ? 0.75 : 0.28); g.lineWidth = 1.4; g.stroke(); g.restore();
    // a little moss and leaves grown onto the wood
    const RL = new RNG(w + h * 13);
    leafPair(g, 12, 5, 0.8, -2.5, RL);
    leafPair(g, w - 14, h - 3, 0.72, 0.6, RL);
  }, S);
  c.ox = pad + w / 2; c.oy = pad + h / 2; addTex(scene, key, c);
  return key;
}

// wooden framed panel with a dark inset, for dialogs and screens
export function panelTex(scene, w, h) {
  const key = `m_panel_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const pad = 26;
  const c = bake(w + pad * 2, h + pad * 2, (g) => {
    const R = new RNG(w * 3 + h);
    g.translate(pad, pad);
    g.save(); g.translate(0, 12); g.filter = 'blur(10px)'; rr(g, 0, 0, w, h, 30); g.fillStyle = 'rgba(8,2,18,0.6)'; g.fill(); g.restore();
    rr(g, 0, 0, w, h, 30);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8a5a30'); gr.addColorStop(0.5, '#6a4324'); gr.addColorStop(1, '#4a2c16');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip(); grain(g, 0, 0, w, h, R, 0.3);
    const top = g.createLinearGradient(0, 0, 0, 40); top.addColorStop(0, 'rgba(255,230,180,0.35)'); top.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = top; g.fillRect(0, 0, w, 40);
    g.restore();
    rr(g, 0, 0, w, h, 30); g.strokeStyle = '#27140a'; g.lineWidth = 3; g.stroke();
    // inset
    rr(g, 16, 16, w - 32, h - 32, 20);
    const ig = g.createLinearGradient(0, 16, 0, h - 16); ig.addColorStop(0, '#2c1a22'); ig.addColorStop(1, '#1a0f18');
    g.fillStyle = ig; g.fill();
    g.save(); g.clip();
    const vg = g.createRadialGradient(w / 2, h * 0.3, 20, w / 2, h / 2, Math.max(w, h) * 0.7); vg.addColorStop(0, 'rgba(120,70,60,0.28)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    const sh = g.createLinearGradient(0, 16, 0, 46); sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(0, 16, w, 30);
    g.restore();
    rr(g, 16, 16, w - 32, h - 32, 20); g.strokeStyle = 'rgba(20,8,4,0.9)'; g.lineWidth = 2.5; g.stroke();
    rr(g, 13, 13, w - 26, h - 26, 22); g.strokeStyle = 'rgba(255,214,150,0.22)'; g.lineWidth = 1.2; g.stroke();
    const RL = new RNG(w * 5 + h * 2);
    mossCap(g, 34, 34 + Math.min(110, w * 0.2), 4, (x) => x, RL, 0.55);
    leafPair(g, 20, 8, 1.2, -2.4, RL); leafPair(g, w - 18, h - 10, 1.15, 0.7, RL); leafPair(g, w - 26, 12, 0.9, -0.7, RL);
  }, Math.max(1.5, view.artScale));
  c.ox = pad + w / 2; c.oy = pad + h / 2; addTex(scene, key, c);
  return key;
}

// stone lettering: extruded, bevelled, cracked and a little mossy
function stoneGlyph(g, ch, x, y, size, rot, seed, S) {
  const R = new RNG(seed);
  const font = `${size}px "Lilita One", "Arial Black", sans-serif`;
  g.save(); g.translate(x, y); g.rotate(rot);
  g.font = font; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const w = g.measureText(ch).width, pad = 26;
  // extrusion towards bottom-right
  for (let i = 13; i >= 1; i--) { g.fillStyle = mixHex('#33200f', '#8a6a46', 1 - i / 13); g.fillText(ch, i * 0.55, i * 1.05); }
  g.strokeStyle = '#24140a'; g.lineWidth = 7; g.strokeText(ch, 0, 0);
  const c = tmp((w + pad * 2) * S, (size * 1.3 + pad * 2) * S), q = c.getContext('2d');
  q.scale(S, S); q.font = font; q.textBaseline = 'alphabetic'; q.lineJoin = 'round';
  const bx = pad, by = pad + size;
  const face = q.createLinearGradient(0, by - size * 0.74, 0, by);
  face.addColorStop(0, '#fff6dc'); face.addColorStop(0.5, '#ecdab0'); face.addColorStop(1, '#c9ab7c');
  q.fillStyle = face; q.fillText(ch, bx, by);
  q.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 260; i++) { q.fillStyle = rgba(R.chance(0.5) ? '#ffffff' : '#7a5a3a', R.range(0.05, 0.16)); q.beginPath(); q.ellipse(bx + R.range(0, w), by - R.range(0, size * 0.76), R.range(0.6, 3.4), R.range(0.6, 2.2), R.range(0, 3), 0, TAU); q.fill(); }
  for (let k = 0; k < 4; k++) {   // cracks
    let cx = bx + R.range(0.1, 0.9) * w, cy = by - R.range(0.05, 0.75) * size; const pts = [[cx, cy]];
    for (let j = 0; j < 5; j++) { cx += R.range(-12, 12); cy += R.range(8, 18) * (R.chance(0.8) ? 1 : -1); pts.push([cx, cy]); }
    q.strokeStyle = 'rgba(86,56,34,0.75)'; q.lineWidth = 1.7; q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1]))); q.stroke();
    q.strokeStyle = 'rgba(255,255,255,0.4)'; q.lineWidth = 1; q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(p[0] + 1.3, p[1] + 0.8) : q.moveTo(p[0] + 1.3, p[1] + 0.8))); q.stroke();
  }
  const sheen = q.createLinearGradient(0, by - size * 0.76, 0, by - size * 0.42); sheen.addColorStop(0, 'rgba(255,255,255,0.5)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = sheen; q.fillRect(0, 0, w + pad * 2, size * 1.3 + pad * 2);
  const low = q.createLinearGradient(0, by - size * 0.25, 0, by); low.addColorStop(0, 'rgba(122,78,44,0)'); low.addColorStop(1, 'rgba(122,78,44,0.42)');
  q.fillStyle = low; q.fillRect(0, 0, w + pad * 2, size * 1.3 + pad * 2);
  q.lineWidth = 5; q.strokeStyle = 'rgba(255,255,255,0.6)'; q.strokeText(ch, bx - 1.2, by - 1.7);
  q.strokeStyle = 'rgba(104,64,36,0.45)'; q.strokeText(ch, bx + 1.5, by + 1.9);
  g.drawImage(c, -bx, -by, c.width / S, c.height / S);
  g.restore();
  return w;
}

function bakeLogo(scene) {
  const S = Math.max(2, view.artScale);
  const c = bake(LOGO.w, LOGO.h, (g) => {
    const R = new RNG(123);
    const O = LOGO.o;
    // turquoise halo with a little world-tree above the O
    g.save();
    soft(g, O.x, O.y - 74, 130, 110, '#4ff0ff', 0.4);
    g.shadowColor = '#6ff6ff'; g.shadowBlur = 16; g.lineCap = 'round';
    g.strokeStyle = 'rgba(190,255,255,0.95)'; g.lineWidth = 4.5; g.beginPath(); g.arc(O.x, O.y - 52, 92, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.strokeStyle = 'rgba(150,246,255,0.7)'; g.lineWidth = 2.5; g.beginPath(); g.arc(O.x, O.y - 46, 108, Math.PI * 1.16, Math.PI * 1.6); g.stroke();
    g.beginPath(); g.arc(O.x, O.y - 46, 108, Math.PI * 1.7, Math.PI * 1.86); g.stroke();
    g.restore();
    g.fillStyle = '#0d4a4c'; g.strokeStyle = '#0d4a4c'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(O.x, O.y - 60); g.quadraticCurveTo(O.x + 3, O.y - 86, O.x - 1, O.y - 104); g.stroke();
    g.lineWidth = 2.6; for (const [dx, dy] of [[-16, -112], [14, -114], [-6, -120], [22, -100], [-24, -98]]) { g.beginPath(); g.moveTo(O.x - 1, O.y - 98); g.quadraticCurveTo(O.x + dx * 0.4, O.y + dy + 14, O.x + dx, O.y + dy); g.stroke(); }
    cloud(g, O.x, O.y - 108, 46, 19, 7, { hi: '#d6fff8', mid: '#3fbcae', sh: '#0f4a4c' }, 1, 0.4, O.x - 200, O.y - 300);

    // wooden plaque
    const plaque = () => { g.beginPath(); g.moveTo(92, 62); g.bezierCurveTo(240, 46, 470, 46, 612, 64); g.bezierCurveTo(664, 72, 672, 150, 650, 214); g.bezierCurveTo(640, 244, 560, 250, 350, 250); g.bezierCurveTo(140, 250, 62, 244, 50, 214); g.bezierCurveTo(28, 150, 40, 70, 92, 62); g.closePath(); };
    g.save(); g.translate(0, 14); g.filter = 'blur(9px)'; plaque(); g.fillStyle = 'rgba(14,4,26,0.55)'; g.fill(); g.restore();
    g.save(); g.translate(0, 8); plaque(); g.fillStyle = '#2a170b'; g.fill(); g.restore();
    plaque();
    const pg = g.createLinearGradient(0, 50, 0, 250); pg.addColorStop(0, '#7a5230'); pg.addColorStop(0.5, '#5a3a20'); pg.addColorStop(1, '#3c2412');
    g.fillStyle = pg; g.fill();
    g.save(); g.clip(); grain(g, 30, 50, 640, 200, R, 0.3);
    const tl = g.createLinearGradient(0, 50, 0, 96); tl.addColorStop(0, 'rgba(255,220,160,0.35)'); tl.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = tl; g.fillRect(30, 50, 640, 50);
    g.restore();
    plaque(); g.strokeStyle = '#231208'; g.lineWidth = 3.5; g.stroke();

    // MOYA
    const size = 172, base = 214;
    stoneGlyph(g, 'M', 82, base, size, -0.03, 11, S);
    // the O: a stone ring around a pool of turquoise light
    g.save(); g.translate(O.x, O.y);
    for (let i = 13; i >= 1; i--) { g.strokeStyle = mixHex('#33200f', '#8a6a46', 1 - i / 13); g.lineWidth = 36; g.beginPath(); g.arc(i * 0.55, i * 1.05, 56, 0, TAU); g.stroke(); }
    g.strokeStyle = '#24140a'; g.lineWidth = 43; g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.stroke();
    const pool = g.createRadialGradient(0, 0, 2, 0, 0, 44); pool.addColorStop(0, '#eaffff'); pool.addColorStop(0.35, '#58e6f0'); pool.addColorStop(0.8, '#0f8f9c'); pool.addColorStop(1, '#0a4a5c');
    g.fillStyle = pool; g.beginPath(); g.arc(0, 0, 42, 0, TAU); g.fill();
    const ring = tmp(180 * S, 180 * S), q = ring.getContext('2d'); q.scale(S, S); q.translate(90, 90);
    const rg = q.createLinearGradient(0, -74, 0, 74); rg.addColorStop(0, '#fff6dc'); rg.addColorStop(0.5, '#ecdab0'); rg.addColorStop(1, '#c4a678');
    q.strokeStyle = rg; q.lineWidth = 36; q.beginPath(); q.arc(0, 0, 56, 0, TAU); q.stroke();
    q.globalCompositeOperation = 'source-atop';
    const RR = new RNG(77);
    for (let i = 0; i < 160; i++) { const a = RR.range(0, TAU), d = RR.range(40, 72); q.fillStyle = rgba(RR.chance(0.5) ? '#ffffff' : '#7a5a3a', RR.range(0.05, 0.16)); q.beginPath(); q.ellipse(Math.cos(a) * d, Math.sin(a) * d, RR.range(0.6, 3.2), RR.range(0.6, 2), 0, 0, TAU); q.fill(); }
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + 0.2; q.strokeStyle = 'rgba(86,56,34,0.6)'; q.lineWidth = 1.6; q.beginPath(); q.moveTo(Math.cos(a) * 39, Math.sin(a) * 39); q.lineTo(Math.cos(a + 0.05) * 73, Math.sin(a + 0.05) * 73); q.stroke(); }
    q.strokeStyle = 'rgba(255,255,255,0.6)'; q.lineWidth = 4; q.beginPath(); q.arc(-1.2, -1.7, 73, 0, TAU); q.stroke(); q.beginPath(); q.arc(1.2, 1.7, 38.5, 0, TAU); q.stroke();
    q.strokeStyle = 'rgba(104,64,36,0.5)'; q.beginPath(); q.arc(1.4, 1.9, 73.5, 0, TAU); q.stroke(); q.beginPath(); q.arc(-1.2, -1.7, 38, 0, TAU); q.stroke();
    g.drawImage(ring, -90, -90, 180, 180);
    g.restore();
    stoneGlyph(g, 'Y', 382, base, size, 0.035, 13, S);
    stoneGlyph(g, 'A', 494, base, size, -0.02, 14, S);

    // moss and leaves grown over the letters and the plaque
    const id = (x) => x;
    mossCap(g, 92, 132, 100, id, R, 0.62); mossCap(g, 200, 226, 101, id, R, 0.5); mossCap(g, 392, 424, 101, id, R, 0.55); mossCap(g, 552, 578, 101, id, R, 0.5);
    mossCap(g, 268, 304, 92, id, R, 0.55);
    leafPair(g, 78, 82, 1.5, -2.5, R); leafPair(g, 62, 196, 1.2, 2.7, R); leafPair(g, 640, 84, 1.6, -0.6, R); leafPair(g, 654, 206, 1.25, 0.5, R);
    leafPair(g, 436, 58, 1.1, -1.2, R); leafPair(g, 196, 58, 0.9, -1.9, R);
    // vine along the bottom edge
    g.strokeStyle = '#3f7a34'; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(70, 226); g.bezierCurveTo(180, 262, 300, 244, 420, 256); g.bezierCurveTo(520, 264, 600, 246, 650, 226); g.stroke();
    for (let x = 100; x < 640; x += 46) leaf(g, x, 246 + Math.sin(x * 0.05) * 6, 15, 6.5, R.range(-0.9, 0.9) + (x % 92 ? 0.9 : -0.9), '#d2ee62', '#4f9a3a');

    // subtitle plank
    g.save(); g.translate(350, 304); g.rotate(-0.012);
    g.save(); g.translate(-222, -31 + 8); g.filter = 'blur(6px)'; plankPath(g, 444, 62, new RNG(5), 12); g.fillStyle = 'rgba(14,4,26,0.55)'; g.fill(); g.restore();
    g.save(); g.translate(-222, -31 + 6); plankPath(g, 444, 62, new RNG(5), 12); g.fillStyle = '#2a170b'; g.fill(); g.restore();
    g.save(); g.translate(-222, -31); plankPath(g, 444, 62, new RNG(5), 12);
    const sg = g.createLinearGradient(0, 0, 0, 62); sg.addColorStop(0, '#a26e3a'); sg.addColorStop(0.5, '#7e5229'); sg.addColorStop(1, '#5c3919');
    g.fillStyle = sg; g.fill(); g.save(); g.clip(); grain(g, 0, 0, 444, 62, R, 0.3); g.restore();
    plankPath(g, 444, 62, new RNG(5), 12); g.strokeStyle = '#231208'; g.lineWidth = 3; g.stroke(); g.restore();
    g.font = '33px "Bree Serif", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    try { g.letterSpacing = '3px'; } catch (e) { /* older browsers */ }
    g.fillStyle = '#2a1608'; g.fillText('THE WILD BETWEEN', 1.5, 4);
    const tg = g.createLinearGradient(0, -16, 0, 18); tg.addColorStop(0, '#fff0b8'); tg.addColorStop(1, '#ffb84a');
    g.fillStyle = tg; g.fillText('THE WILD BETWEEN', 0, 1);
    try { g.letterSpacing = '0px'; } catch (e) { /* ignore */ }
    g.fillStyle = '#ffcf6a'; for (const sx of [-196, 196]) { g.beginPath(); g.moveTo(sx - 9, 1); g.lineTo(sx, -5); g.lineTo(sx + 9, 1); g.lineTo(sx, 7); g.closePath(); g.fill(); }
    g.restore();
    leafPair(g, 132, 290, 1.0, 2.6, R); leafPair(g, 572, 318, 1.0, 0.4, R);
  }, S);
  c.ox = LOGO.ax; c.oy = LOGO.ay; addTex(scene, 'm_logo', c);

  // the swirl of light inside the O (rotates in the scene)
  let s2 = bake(120, 120, (g) => {
    g.translate(60, 60);
    soft(g, 0, 0, 58, 58, '#7ffcff', 0.55);
    g.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
      g.save(); g.rotate((arm / 3) * TAU);
      for (let i = 0; i < 26; i++) {
        const t = i / 25, a = t * 3.6, r = 3 + t * 36;
        g.strokeStyle = rgba('#ffffff', 0.9 * (1 - t * 0.7)); g.lineWidth = 5.5 * (1 - t * 0.75);
        g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); const a2 = a + 0.16, r2 = r + 1.5; g.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); g.stroke();
      }
      g.restore();
    }
    soft(g, 0, 0, 14, 14, '#ffffff', 0.95);
  }, S);
  s2.ox = 60; s2.oy = 60; addTex(scene, 'm_swirl', s2);
  // soft warm glow behind hot buttons / the logo
  s2 = bake(240, 120, (g) => { soft(g, 120, 60, 118, 56, '#ffc45a', 0.85); }, 1);
  s2.ox = 120; s2.oy = 60; addTex(scene, 'm_glow', s2);
}

function bakeIcons(scene) {
  const S = Math.max(2, view.artScale);
  const ico = (key, draw) => {
    const c = bake(48, 48, (g) => {
      g.translate(24, 24); g.lineJoin = 'round'; g.lineCap = 'round';
      g.save(); g.translate(0, 2.2); g.fillStyle = 'rgba(30,12,2,0.55)'; g.strokeStyle = 'rgba(30,12,2,0.55)'; draw(g, true); g.restore();
      g.fillStyle = '#fff3d6'; g.strokeStyle = '#fff3d6'; draw(g, false);
    }, S);
    c.ox = 24; c.oy = 24; addTex(scene, key, c);
  };
  ico('m_ico_play', (g) => { g.beginPath(); g.moveTo(-9, -14); g.lineTo(15, 0); g.lineTo(-9, 14); g.closePath(); g.lineWidth = 5; g.stroke(); g.fill(); });
  ico('m_ico_map', (g) => { g.lineWidth = 3; g.beginPath(); g.moveTo(-16, -11); g.lineTo(-5, -15); g.lineTo(5, -11); g.lineTo(16, -15); g.lineTo(16, 11); g.lineTo(5, 15); g.lineTo(-5, 11); g.lineTo(-16, 15); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-5, -15); g.lineTo(-5, 11); g.moveTo(5, -11); g.lineTo(5, 15); g.stroke(); g.beginPath(); g.arc(10.5, -3, 2.6, 0, TAU); g.fill(); });
  ico('m_ico_gear', (g) => { g.lineWidth = 6; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); g.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); g.stroke(); } g.lineWidth = 6.5; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.stroke(); });
  ico('m_ico_trophy', (g) => { g.beginPath(); g.moveTo(-10, -15); g.lineTo(10, -15); g.quadraticCurveTo(10, 2, 0, 4); g.quadraticCurveTo(-10, 2, -10, -15); g.closePath(); g.fill(); g.lineWidth = 3; g.beginPath(); g.arc(-11, -8, 5.5, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(11, -8, 5.5, -Math.PI * 0.5, Math.PI * 0.5); g.stroke(); g.fillRect(-2.5, 3, 5, 7); g.fillRect(-9, 10, 18, 5); });
  ico('m_ico_door', (g) => { g.lineWidth = 3.4; g.strokeRect(-12, -15, 17, 30); g.beginPath(); g.arc(0.5, 1, 1.8, 0, TAU); g.fill(); g.beginPath(); g.moveTo(8, 0); g.lineTo(19, 0); g.moveTo(14, -5); g.lineTo(19, 0); g.lineTo(14, 5); g.stroke(); });
  ico('m_ico_back', (g) => { g.lineWidth = 5; g.beginPath(); g.moveTo(13, 0); g.lineTo(-11, 0); g.moveTo(-2, -10); g.lineTo(-12, 0); g.lineTo(-2, 10); g.stroke(); });
  ico('m_ico_lock', (g) => { g.lineWidth = 4; g.beginPath(); g.arc(0, -5, 7.5, Math.PI, 0); g.stroke(); rr(g, -11, -5, 22, 18, 4); g.fill(); });
  ico('m_ico_seed', (g) => { g.beginPath(); g.moveTo(0, 15); g.bezierCurveTo(-13, 8, -11, -6, 0, -12); g.bezierCurveTo(11, -6, 13, 8, 0, 15); g.fill(); g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(1, -17, 7, -18); g.stroke(); });
  ico('m_ico_sound', (g) => { g.beginPath(); g.moveTo(-14, -5); g.lineTo(-7, -5); g.lineTo(1, -12); g.lineTo(1, 12); g.lineTo(-7, 5); g.lineTo(-14, 5); g.closePath(); g.fill(); g.lineWidth = 3; g.beginPath(); g.arc(2, 0, 8, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(2, 0, 14, -0.8, 0.8); g.stroke(); });
  ico('m_ico_check', (g) => { g.lineWidth = 6; g.beginPath(); g.moveTo(-12, 1); g.lineTo(-4, 10); g.lineTo(13, -10); g.stroke(); });
  ico('m_ico_next', (g) => { g.lineWidth = 5; g.beginPath(); g.moveTo(-13, 0); g.lineTo(11, 0); g.moveTo(2, -10); g.lineTo(12, 0); g.lineTo(2, 10); g.stroke(); });
  ico('m_ico_clock', (g) => { g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.stroke(); g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 0); g.lineTo(6, 4); g.stroke(); });
  ico('m_ico_retry', (g) => { g.lineWidth = 4.5; g.beginPath(); g.arc(0, 0, 11, -0.4, Math.PI * 1.45); g.stroke(); g.beginPath(); g.moveTo(4, -15); g.lineTo(13, -9); g.lineTo(4, -3); g.closePath(); g.fill(); });
}

// small paintings for the world cards
function bakeWorldArt(scene) {
  const S = Math.max(1.5, view.artScale), W = 244, H = 150;
  const art = (key, draw) => {
    const c = bake(W, H, (g) => {
      g.save(); rr(g, 0, 0, W, H, 16); g.clip(); draw(g);
      const v = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 170); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,0,20,0.42)');
      g.fillStyle = v; g.fillRect(0, 0, W, H); g.restore();
      rr(g, 1, 1, W - 2, H - 2, 15); g.strokeStyle = 'rgba(20,8,4,0.9)'; g.lineWidth = 2.5; g.stroke();
    }, S);
    c.ox = W / 2; c.oy = H / 2; addTex(scene, key, c);
  };
  const id = (x) => x;
  art('m_world_sky', (g) => {
    const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, '#2f72c8'); sk.addColorStop(1, '#bfe6ff'); g.fillStyle = sk; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(240,246,255,0.9)'; g.beginPath(); g.arc(186, 36, 22, 0, TAU); g.fill();
    const pal = { hi: '#ffffff', mid: '#eaf4ff', sh: '#a8c4ea' };
    cloud(g, 60, 150, 150, 46, 3, pal, 1, 1.2, 0, -200); cloud(g, 190, 156, 150, 44, 4, pal, 1, 1.2, 0, -200);
    const R = new RNG(4);
    g.save(); g.translate(-498, -60); g.scale(1, 1);
    island(g, { x: 560, y: 150, w: 96, h: 60, seed: 3, fade: 0, moss: 0.8, ruins: [{ kind: 'tower', at: 0.35, w: 18, h: 38 }, { kind: 'tree', at: 0.78, s: 0.5 }], falls: [[0.6, 5, 60]] });
    island(g, { x: 690, y: 128, w: 70, h: 44, seed: 5, fade: 0.25, moss: 0.6, ruins: [{ kind: 'arch', at: 0.5, w: 30, h: 22 }] });
    g.restore(); void R;
  });
  art('m_world_groove', (g) => {
    const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, '#12103c'); sk.addColorStop(1, '#5a2c8a'); g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const R = new RNG(8);
    for (let i = 0; i < 40; i++) { g.fillStyle = rgba('#ffffff', R.range(0.2, 0.8)); g.fillRect(R.range(0, W), R.range(0, 80), 1.3, 1.3); }
    soft(g, 190, 38, 60, 60, '#fff3c8', 0.35); g.fillStyle = '#fff6da'; g.beginPath(); g.arc(190, 38, 20, 0, TAU); g.fill();
    for (const [x, w2] of [[30, 16], [84, 22], [150, 14], [218, 20]]) { const tg = g.createLinearGradient(x, 0, x + w2, 0); tg.addColorStop(0, '#140c2c'); tg.addColorStop(1, '#2c1c4c'); g.fillStyle = tg; g.fillRect(x, 0, w2, H); }
    cloud(g, 60, 26, 150, 44, 5, { hi: '#3c5a6a', mid: '#243a52', sh: '#141c3a' }, 1, 0.8, 190, 38); cloud(g, 200, 4, 130, 36, 6, { hi: '#34506a', mid: '#20344e', sh: '#121a36' }, 1, 0.8, 190, 38);
    g.strokeStyle = '#1a1030'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-5, 52); g.quadraticCurveTo(122, 96, 250, 50); g.stroke();
    const cols = ['#ffd84a', '#ff6fb0', '#7fe0ff', '#9cff7a'];
    for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, x = -5 + u * 255, y = 52 + 2 * (1 - u) * u * 44 + 5; soft(g, x, y, 12, 12, cols[i % 4], 0.7); g.fillStyle = cols[i % 4]; g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill(); }
    g.fillStyle = '#1c2a4a'; g.fillRect(0, 126, W, 30); mossCap(g, -4, W + 4, 128, () => '#3cb59a', R, 0.7);
    for (const [x, c1] of [[44, '#7ad8ff'], [130, '#ff7ad0'], [200, '#9cff7a']]) { soft(g, x, 118, 16, 12, c1, 0.6); g.fillStyle = c1; g.beginPath(); g.ellipse(x, 116, 9, 5, 0, Math.PI, 0); g.fill(); g.fillStyle = '#e8e0ff'; g.fillRect(x - 1.6, 116, 3.2, 9); }
  });
  art('m_world_chase', (g) => {
    const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, '#5a2a78'); sk.addColorStop(0.55, '#f0845a'); sk.addColorStop(1, '#ffd08a'); g.fillStyle = sk; g.fillRect(0, 0, W, H);
    soft(g, 122, 104, 120, 70, '#fff0b0', 0.55);
    // the King looming behind the ruins
    g.fillStyle = '#2a1242'; g.beginPath(); g.arc(122, 150, 84, Math.PI, 0); g.fill();
    g.beginPath(); g.moveTo(86, 74); g.lineTo(80, 44); g.lineTo(100, 60); g.lineTo(122, 34); g.lineTo(144, 60); g.lineTo(164, 44); g.lineTo(158, 74); g.closePath(); g.fill();
    for (const ex of [98, 146]) { soft(g, ex, 100, 20, 16, '#ffd23f', 0.8); g.fillStyle = '#ffe36a'; g.beginPath(); g.ellipse(ex, 100, 10, 7, ex < 122 ? 0.3 : -0.3, 0, TAU); g.fill(); g.fillStyle = '#2a1242'; g.beginPath(); g.arc(ex, 101, 3.4, 0, TAU); g.fill(); }
    const C2 = (h) => mixHex(h, '#5a2a5a', 0.45);
    stone(g, 14, 62, 26, 96, C2, 1); stone(g, 200, 46, 30, 110, C2, -1); stone(g, 60, 96, 20, 60, C2, 1); stone(g, 170, 104, 18, 50, C2, -1);
    g.fillStyle = '#3a1a3a'; g.fillRect(0, 132, W, 20); mossCap(g, -4, W + 4, 134, () => '#b3c94a', new RNG(3), 0.7);
  });
  art('m_world_coast', (g) => {
    const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, '#2a8ab8'); sk.addColorStop(0.6, '#a8e6dc'); sk.addColorStop(1, '#f6e6b0'); g.fillStyle = sk; g.fillRect(0, 0, W, H);
    soft(g, 60, 40, 60, 60, '#fff6c8', 0.7); g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(60, 40, 15, 0, TAU); g.fill();
    cloud(g, 170, 46, 110, 30, 9, { hi: '#ffffff', mid: '#e6f6ff', sh: '#9cc8e0' }, 1, 1, 60, 40);
    const sea = g.createLinearGradient(0, 84, 0, H); sea.addColorStop(0, '#2fb6c8'); sea.addColorStop(1, '#0f5a8a'); g.fillStyle = sea; g.fillRect(0, 84, W, 70);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.6; for (let y = 92; y < 150; y += 11) { g.beginPath(); for (let x = -10; x < W + 10; x += 22) { g.moveTo(x + (y % 22), y); g.quadraticCurveTo(x + 6 + (y % 22), y - 3, x + 12 + (y % 22), y); } g.stroke(); }
    const C3 = (h) => mixHex(h, '#3f9ab0', 0.35);
    stone(g, 150, 54, 22, 70, C3, 1); stone(g, 186, 70, 18, 54, C3, 1); stone(g, 142, 46, 70, 12, C3, 1);
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(40, 150); g.quadraticCurveTo(52, 110, 46, 78); g.stroke();
    for (let k = 0; k < 6; k++) leaf(g, 46, 78, 40, 9, -2.8 + k * 0.52, '#7fc04a', '#2f6f3e');
  });
}

export function ensureUiArt(scene) {
  if (scene.textures.exists('m_logo')) return;
  bakeLogo(scene); bakeIcons(scene); bakeWorldArt(scene);
}
