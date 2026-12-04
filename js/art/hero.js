// Zip the flying squirrel, drawn fresh every frame (cutout-style rig with outlines).
// Origin (0,0) = between the feet. Logical units. Facing handled here.
import { TAU, lerp, clamp } from '../engine/util.js';
import { hero3d } from '../art3d/hero3d.js';

export const HERO_W = 200, HERO_H = 180, HERO_AX = 100, HERO_AY = 132; // canvas size + feet anchor

const OUT = '#2a1630';
const C = {
  fur: '#f2893b', furHi: '#ffb062', furSh: '#c25a22', furDeep: '#9c4519',
  cream: '#fff1dc', creamSh: '#efd2ad',
  paw: '#ffe7c8', nose: '#3a1b2a',
  tail: '#e57a30', tailHi: '#ffc07a', tailTip: '#fff1dc',
  strap: '#6b3b22', brass: '#e0a83a', brassSh: '#a8702a', lens: '#7fe0ff', lensSh: '#2f9ad0',
  eye: '#21142d', cheek: 'rgba(255,105,140,0.55)', membrane: '#ffc98e', membraneHi: '#fff0d8', membraneEdge: '#d9702e',
};

function outlined(g, pathFn, fill, lw = 3.4) {
  g.beginPath(); pathFn(g);
  g.lineWidth = lw; g.strokeStyle = OUT; g.stroke();
  g.fillStyle = fill; g.fill();
}
function limb(g, x1, y1, cx, cy, x2, y2, w, color) {
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2);
  g.lineWidth = w + 3.4; g.strokeStyle = OUT; g.stroke();
  g.lineWidth = w; g.strokeStyle = color; g.stroke();
}

// Fluffy tail along points (world-relative), drawn as overlapping puffs.
function drawTail(g, pts) {
  const n = pts.length;
  const rad = (i) => { const t = i / (n - 1); return 4.5 + Math.sin(t * Math.PI) * 7 + t * 1.5; };
  // outline pass
  g.fillStyle = OUT;
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc(pts[i].x, pts[i].y, rad(i) + 1.8, 0, TAU); g.fill(); }
  // fill pass
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    g.fillStyle = t > 0.82 ? C.tailTip : C.tail;
    g.beginPath(); g.arc(pts[i].x, pts[i].y, rad(i), 0, TAU); g.fill();
  }
  // highlight stripe
  g.fillStyle = C.tailHi;
  for (let i = 1; i < n - 1; i++) {
    const t = i / (n - 1);
    if (t > 0.8) continue;
    g.globalAlpha = 0.75;
    g.beginPath(); g.arc(pts[i].x - 1.5, pts[i].y - 2, rad(i) * 0.45, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  // fur tufts at the tip
  const a = pts[n - 1], b = pts[n - 2];
  const dx = a.x - b.x, dy = a.y - b.y, L = Math.hypot(dx, dy) || 1;
  g.fillStyle = C.tailTip;
  for (let k = -1; k <= 1; k++) {
    const ang = Math.atan2(dy, dx) + k * 0.5;
    g.beginPath(); g.ellipse(a.x + Math.cos(ang) * 7, a.y + Math.sin(ang) * 7, 4.5, 2.6, ang, 0, TAU); g.fill();
  }
}

// The hero is a 3D model (js/art3d/hero3d.js) rendered into this canvas; the hand-drawn 2D
// squirrel below stays as the fallback when WebGL for the 3D renderer is not available.
const use2d = typeof location !== 'undefined' && /[?&]hero2d/.test(location.search);
export function drawHero(g, pose) {
  if (!use2d) {
    const m = g.getTransform();
    const c = hero3d.render(pose, Math.min(4, Math.max(0.5, Math.hypot(m.a, m.b))));
    if (c) { g.drawImage(c, -HERO_AX, -HERO_AY, HERO_W, HERO_H); return; }
  }
  drawHero2D(g, pose);
}

export function drawHero2D(g, pose) {
  const f = pose.facing >= 0 ? 1 : -1;
  const st = pose.state;
  const t = pose.time;
  const ph = pose.runPhase;
  const gl = clamp(pose.glide || 0, 0, 1);

  if (pose.tail && pose.tail.length > 1) drawTail(g, pose.tail);

  g.save();
  g.scale(f, 1);
  const sy = pose.squash, sx = 1 / Math.sqrt(Math.max(0.3, sy));
  g.rotate(pose.lean);
  g.scale(sx, sy);
  // gliding: tip the whole body forward around its middle
  if (gl > 0) { g.translate(0, -28); g.rotate(gl * 0.55); g.translate(0, 28); }

  const bob = pose.bob || 0;
  const HIP = -14 + bob, SH = -31 + bob;
  const HX = 3, HY = -51 + bob;

  let fA, fB, hA, hB;
  const sw = Math.sin(ph), cw = Math.cos(ph);
  if (st === 'run') {
    const k = pose.speedK;
    fA = { x: 3 + sw * 12 * k, y: -Math.max(0, -cw) * 9 * k };
    fB = { x: -3 - sw * 12 * k, y: -Math.max(0, cw) * 9 * k };
    if (pose.sprint) { hA = { x: -12, y: SH + 6 + sw * 2 }; hB = { x: -16, y: SH + 3 - sw * 2 }; }
    else { hA = { x: 5 - sw * 11 * k, y: SH + 12 + cw * 1.5 }; hB = { x: -4 + sw * 11 * k, y: SH + 12 - cw * 1.5 }; }
  } else if (st === 'jump') {
    fA = { x: 7, y: -9 }; fB = { x: -5, y: -4 };
    hA = { x: 18, y: SH + 1 }; hB = { x: -16, y: SH - 7 };
  } else if (st === 'fall') {
    const w = Math.sin(t * 22) * 3;
    fA = { x: 6, y: 1 }; fB = { x: -6, y: -2 };
    hA = { x: 20, y: SH - 12 + w }; hB = { x: -17, y: SH - 13 - w };
  } else if (st === 'glide') {
    const s = Math.sin(t * 9) * 1.5;
    fA = { x: -14, y: -6 + s }; fB = { x: -18, y: -10 + s };
    hA = { x: 22, y: SH - 4 - s }; hB = { x: 18, y: SH - 8 - s };
  } else if (st === 'wall') {
    fA = { x: -9, y: -6 }; fB = { x: 1, y: -1 };
    hA = { x: -14, y: SH - 10 }; hB = { x: -15, y: SH + 4 };
  } else if (st === 'pound') {
    fA = { x: 5, y: -8 }; fB = { x: -5, y: -8 };
    hA = { x: 10, y: SH - 5 }; hB = { x: -10, y: SH - 5 };
  } else if (st === 'hurt') {
    fA = { x: 8, y: -3 }; fB = { x: -8, y: -6 };
    hA = { x: 18, y: SH - 12 }; hB = { x: -16, y: SH - 12 };
  } else if (st === 'win') {
    const s = Math.sin(t * 10);
    fA = { x: 6, y: 0 }; fB = { x: -6, y: 0 };
    hA = { x: 20, y: SH - 22 + s * 3 }; hB = { x: -18, y: SH - 22 - s * 3 };
  } else if (st === 'skid') {
    fA = { x: 10, y: 0 }; fB = { x: -3, y: 0 }; hA = { x: 2, y: SH + 10 }; hB = { x: -12, y: SH + 6 };
  } else {
    const br = Math.sin(t * 2.6) * 1.2;
    fA = { x: 6, y: 0 }; fB = { x: -5, y: 0 }; hA = { x: 10, y: SH + 12 + br }; hB = { x: -8, y: SH + 12 + br };
  }

  let fist = false;
  if (pose.punch >= 0) {
    const p = pose.punch;
    const ext = p < 0.35 ? Math.sin((p / 0.35) * Math.PI / 2) : p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    if (pose.punchUp) hA = { x: lerp(3, 4, ext), y: lerp(SH + 6, SH - 46, ext) };
    else hA = { x: lerp(5, 34, ext), y: lerp(SH + 8, SH - 1, ext) };
    fist = ext > 0.15;
  }

  // ---- glide membranes (behind body) ----
  if (gl > 0.05) {
    g.globalAlpha = Math.min(1, gl * 1.4);
    outlined(g, (q) => {
      q.moveTo(hB.x, hB.y); q.quadraticCurveTo(0, SH + 2, fB.x + 1, fB.y - 4);
      q.quadraticCurveTo((hB.x + fB.x) / 2 - 2, (hB.y + fB.y) / 2 + 20, hB.x, hB.y);
    }, C.furDeep, 3);
    g.globalAlpha = 1;
  }

  // ---- back limbs ----
  limb(g, -4, HIP, -4 + (fB.x + 4) * 0.5 + 3, (HIP + fB.y) * 0.5, fB.x, fB.y - 3, 6.6, C.furSh);
  drawFoot(g, fB.x, fB.y, true, st);
  limb(g, -5, SH, -10, (SH + hB.y) * 0.5 + 3, hB.x, hB.y, 5.4, C.furSh);
  outlined(g, (q) => q.arc(hB.x, hB.y, 4.2, 0, TAU), C.creamSh, 3);

  // ---- body ----
  const bg = g.createLinearGradient(-10, SH - 6, 10, HIP + 6);
  bg.addColorStop(0, C.furHi); bg.addColorStop(0.45, C.fur); bg.addColorStop(1, C.furSh);
  outlined(g, (q) => q.ellipse(0, -25 + bob, 12.5, 13, 0, 0, TAU), bg);
  g.fillStyle = C.cream; g.beginPath(); g.ellipse(4.5, -22 + bob, 6.5, 9, 0.15, 0, TAU); g.fill();

  // ---- front glide membrane ----
  if (gl > 0.05) {
    g.globalAlpha = Math.min(1, gl * 1.4);
    const mg = g.createLinearGradient(0, SH - 10, 0, 6);
    mg.addColorStop(0, C.membraneHi); mg.addColorStop(1, C.membrane);
    outlined(g, (q) => {
      q.moveTo(hA.x, hA.y); q.quadraticCurveTo(2, SH + 4, fA.x + 1, fA.y - 4);
      q.quadraticCurveTo((hA.x + fA.x) / 2, (hA.y + fA.y) / 2 + 24, hA.x, hA.y);
    }, mg, 3);
    // little fur fringe along the edge
    g.strokeStyle = C.membraneEdge; g.lineWidth = 2.2; g.globalAlpha *= 0.9;
    g.beginPath(); g.moveTo(hA.x - 2, hA.y + 3); g.quadraticCurveTo((hA.x + fA.x) / 2, (hA.y + fA.y) / 2 + 20, fA.x + 2, fA.y - 2); g.stroke();
    g.globalAlpha = 1;
  }

  // ---- front leg ----
  limb(g, 4, HIP, 4 + (fA.x - 4) * 0.5 + 3, (HIP + fA.y) * 0.5, fA.x, fA.y - 3, 6.8, C.fur);
  drawFoot(g, fA.x, fA.y, false, st);

  const armBehind = hA.y < SH - 8 && gl < 0.5;
  if (armBehind) drawFrontArm(g, hA, SH, fist);

  // ---- head ----
  // ears
  outlined(g, (q) => q.ellipse(HX - 9, HY - 15, 5.5, 8, -0.35, 0, TAU), C.furSh, 3);
  g.fillStyle = '#ff9fb0'; g.beginPath(); g.ellipse(HX - 9, HY - 14, 2.6, 4.6, -0.35, 0, TAU); g.fill();
  const hg = g.createRadialGradient(HX - 5, HY - 7, 2, HX, HY, 19);
  hg.addColorStop(0, C.furHi); hg.addColorStop(0.55, C.fur); hg.addColorStop(1, C.furSh);
  outlined(g, (q) => q.arc(HX, HY, 16.5, 0, TAU), hg);
  outlined(g, (q) => q.ellipse(HX + 5, HY - 16, 5.5, 8.5, 0.25, 0, TAU), C.fur, 3);
  g.fillStyle = '#ff9fb0'; g.beginPath(); g.ellipse(HX + 5, HY - 15, 2.6, 5, 0.25, 0, TAU); g.fill();
  // cream face patch + muzzle
  g.fillStyle = C.cream;
  g.beginPath(); g.ellipse(HX + 8, HY + 4, 9.5, 8.5, 0, 0, TAU); g.fill();
  outlined(g, (q) => q.ellipse(HX + 15, HY + 5, 6.5, 5.2, 0.1, 0, TAU), C.cream, 2.6);
  // nose
  g.fillStyle = C.nose; g.beginPath(); g.ellipse(HX + 20.5, HY + 2.5, 2.8, 2.1, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(HX + 19.8, HY + 1.8, 0.8, 0, TAU); g.fill();

  // eyes
  const blink = pose.blink, expr = pose.expr, look = pose.lookY || 0;
  const eye = (ex, ey, rx, ry) => {
    if (expr === 'hurt') {
      g.strokeStyle = C.eye; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(ex - 3, ey - 3); g.lineTo(ex + 2, ey); g.lineTo(ex - 3, ey + 3); g.stroke();
      return;
    }
    const k = Math.max(0.12, 1 - blink);
    if (expr === 'happy' && k > 0.5) {
      g.strokeStyle = C.eye; g.lineWidth = 2.4;
      g.beginPath(); g.arc(ex, ey + 1.5, rx * 1.05, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      return;
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex, ey, rx + 1.4, ry * k + 1.4, 0, 0, TAU); g.fill();
    g.fillStyle = C.eye; g.beginPath(); g.ellipse(ex + 0.6, ey + 0.3, rx, ry * k, 0, 0, TAU); g.fill();
    if (k > 0.5) {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + 1.6, ey - ry * 0.4, rx * 0.45, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(ex - 0.6, ey + ry * 0.45, rx * 0.22, 0, TAU); g.fill();
    }
  };
  eye(HX + 3, HY - 3 + look, 3.1, 4.8);
  eye(HX + 11.5, HY - 2.5 + look, 3.5, 5.2);
  // brows (determined when punching)
  if (expr === 'focus') {
    g.strokeStyle = C.eye; g.lineWidth = 2;
    g.beginPath(); g.moveTo(HX + 8, HY - 10); g.lineTo(HX + 15, HY - 8.5); g.stroke();
  }
  g.fillStyle = C.cheek; g.beginPath(); g.ellipse(HX + 5, HY + 6, 3, 2, 0, 0, TAU); g.fill();
  // mouth + buck teeth
  g.strokeStyle = C.eye; g.lineWidth = 1.7;
  if (expr === 'open' || expr === 'hurt') {
    g.fillStyle = '#7a2140';
    g.beginPath(); g.ellipse(HX + 14, HY + 11.5, 2.8, 3.4, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(HX + 12.6, HY + 8.6, 2.8, 2.2);
  } else {
    g.beginPath(); g.moveTo(HX + 10, HY + 9.2); g.quadraticCurveTo(HX + 14.5, HY + 13.5, HX + 19, HY + 8.8); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = 1;
    g.beginPath(); g.rect(HX + 13.2, HY + 10, 3.4, 3); g.fill(); g.stroke();
  }

  // aviator goggles on the forehead
  g.strokeStyle = OUT; g.lineWidth = 5.2;
  g.beginPath(); g.arc(HX, HY + 1, 15.6, -2.75, -0.95); g.stroke();
  g.strokeStyle = C.strap; g.lineWidth = 3;
  g.beginPath(); g.arc(HX, HY + 1, 15.6, -2.75, -0.95); g.stroke();
  const lensAt = (lx, ly, r) => {
    outlined(g, (q) => q.arc(lx, ly, r + 1.6, 0, TAU), C.brass, 2.6);
    const lg = g.createRadialGradient(lx - r * 0.3, ly - r * 0.3, 0.5, lx, ly, r);
    lg.addColorStop(0, '#e6fbff'); lg.addColorStop(0.45, C.lens); lg.addColorStop(1, C.lensSh);
    g.fillStyle = lg; g.beginPath(); g.arc(lx, ly, r, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(lx - r * 0.35, ly - r * 0.35, r * 0.32, r * 0.18, -0.6, 0, TAU); g.fill();
  };
  lensAt(HX - 1, HY - 14.5, 3.2);
  lensAt(HX + 7.5, HY - 14.2, 3.5);

  if (!armBehind) drawFrontArm(g, hA, SH, fist);
  g.restore();
}

function drawFrontArm(g, hA, SH, fist) {
  const raised = hA.y < SH - 8;
  limb(g, 5, SH, raised ? 15 : 9, raised ? SH - 6 : (SH + hA.y) * 0.5 + (fist ? 0 : 4), hA.x, hA.y, 5.8, C.fur);
  if (fist) {
    const hg2 = g.createRadialGradient(hA.x - 1.5, hA.y - 2, 1, hA.x, hA.y, 8);
    hg2.addColorStop(0, '#ffffff'); hg2.addColorStop(1, C.paw);
    outlined(g, (q) => q.arc(hA.x, hA.y, 6.8, 0, TAU), hg2);
    g.strokeStyle = C.creamSh; g.lineWidth = 1.2;
    g.beginPath(); g.arc(hA.x + 1.5, hA.y, 3.5, -1, 1); g.stroke();
  } else {
    outlined(g, (q) => q.arc(hA.x, hA.y, 4.6, 0, TAU), C.paw, 3);
  }
}

function drawFoot(g, x, y, back, st) {
  const tilt = st === 'jump' || st === 'fall' ? 0.35 : st === 'glide' ? -0.9 : 0;
  g.save();
  g.translate(x + 2.5, y - 3.4);
  g.rotate(tilt);
  outlined(g, (q) => q.ellipse(0, 0, 8.2, 4.4, 0, 0, TAU), back ? C.creamSh : C.paw, 3.2);
  if (!back) {
    g.strokeStyle = C.creamSh; g.lineWidth = 1;
    g.beginPath(); g.moveTo(4, -1.5); g.lineTo(4.5, 2); g.moveTo(6.2, -1); g.lineTo(6.5, 2); g.stroke();
  }
  g.restore();
}
