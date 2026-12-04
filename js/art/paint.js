// Procedural painting helpers used to bake scenery. All drawing in logical units.
import { TAU, RNG, lerp, mixHex, rgba } from '../engine/util.js';

// Periodic ridge (tileable across width W): y = base + sum(a_k sin(2πkx/W + φ))
export function ridge(W, base, amp, seed, harmonics = [2, 3, 5, 8, 13], step = 8) {
  const r = new RNG(seed);
  const comps = harmonics.map((k, i) => ({ k, a: amp * r.range(0.4, 1) / (1 + i * 0.55), p: r.range(0, TAU) }));
  const pts = [];
  for (let x = 0; x <= W; x += step) {
    let y = base;
    for (const c of comps) y += c.a * Math.sin((TAU * c.k * x) / W + c.p);
    pts.push([x, y]);
  }
  return pts;
}
export function fillRidge(g, pts, bottom, style) {
  g.beginPath();
  g.moveTo(pts[0][0], bottom);
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(pts[pts.length - 1][0], bottom);
  g.closePath();
  g.fillStyle = style; g.fill();
}
// Draw fn at x and its wrapped copies so panels tile seamlessly.
export function wrap(W, x, r, fn) {
  fn(x);
  if (x - r < 0) fn(x + W);
  if (x + r > W) fn(x - W);
}

export function blobCluster(g, x, y, r, fill, hi, seed, n = 9) {
  const R = new RNG(seed);
  const circles = [];
  for (let i = 0; i < n; i++) {
    const a = R.range(0, TAU), d = R.range(0, r * 0.75);
    circles.push([x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * 0.7, r * R.range(0.42, 0.7)]);
  }
  g.fillStyle = fill;
  for (const c of circles) { g.beginPath(); g.arc(c[0], c[1], c[2], 0, TAU); g.fill(); }
  if (hi) {
    g.fillStyle = hi;
    for (const c of circles) { if (c[1] < y) { g.beginPath(); g.arc(c[0] - c[2] * 0.2, c[1] - c[2] * 0.25, c[2] * 0.62, 0, TAU); g.fill(); } }
  }
}

export function trunk(g, x, baseY, h, w, color, dark, seed, opts = {}) {
  const R = new RNG(seed);
  const lean = opts.lean !== undefined ? opts.lean : R.range(-0.08, 0.08);
  const topX = x + lean * h, topW = w * (opts.taper || 0.62);
  const midX = (x + topX) / 2 + R.range(-w * 0.3, w * 0.3);
  g.beginPath();
  // roots flare
  g.moveTo(x - w * 1.25, baseY);
  g.quadraticCurveTo(x - w * 0.55, baseY - w * 0.25, x - w * 0.5, baseY - w * 0.9);
  g.quadraticCurveTo(midX - w * 0.5, baseY - h * 0.5, topX - topW / 2, baseY - h);
  g.lineTo(topX + topW / 2, baseY - h);
  g.quadraticCurveTo(midX + w * 0.5, baseY - h * 0.5, x + w * 0.5, baseY - w * 0.9);
  g.quadraticCurveTo(x + w * 0.55, baseY - w * 0.25, x + w * 1.25, baseY);
  g.closePath();
  g.fillStyle = color; g.fill();
  if (dark) {
    // shading side + bark lines
    g.save(); g.clip();
    const gr = g.createLinearGradient(x - w, 0, x + w, 0);
    gr.addColorStop(0, rgba(dark, 0.0)); gr.addColorStop(0.55, rgba(dark, 0.15)); gr.addColorStop(1, rgba(dark, 0.75));
    g.fillStyle = gr; g.fillRect(x - w * 2, baseY - h - 10, w * 4 + Math.abs(lean * h), h + 20);
    g.strokeStyle = rgba(dark, 0.55); g.lineWidth = Math.max(1, w * 0.06);
    const lines = Math.floor(3 + w / 14);
    for (let i = 0; i < lines; i++) {
      const fx = R.range(-0.4, 0.4);
      g.beginPath();
      g.moveTo(x + fx * w, baseY - R.range(0, w));
      g.quadraticCurveTo(midX + fx * w * 0.8 + R.range(-6, 6), baseY - h * 0.5, topX + fx * topW, baseY - h - 5);
      g.stroke();
    }
    g.restore();
  }
  return { topX, topY: baseY - h };
}

export function fern(g, x, y, size, color, seed, dark) {
  const R = new RNG(seed);
  const n = R.int(5, 8);
  for (let i = 0; i < n; i++) {
    const a = lerp(-2.6, -0.55, i / (n - 1)) + R.range(-0.12, 0.12);
    const len = size * R.range(0.7, 1.05) * (1 - Math.abs(a + 1.57) * 0.25);
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    const cx = x + Math.cos(a) * len * 0.5 + (a < -1.57 ? -1 : 1) * len * 0.12, cy = y + Math.sin(a) * len * 0.5 - len * 0.15;
    g.strokeStyle = dark || color; g.lineWidth = Math.max(1, size * 0.025);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    g.fillStyle = color;
    const leaves = 9;
    for (let j = 1; j <= leaves; j++) {
      const t = j / (leaves + 1);
      const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * cx + t * t * ex;
      const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * cy + t * t * ey;
      const ll = size * 0.16 * (1 - t * 0.7);
      const dir = Math.atan2(ey - cy, ex - cx);
      for (const sgn of [-1, 1]) {
        const la = dir + sgn * 1.0;
        g.beginPath();
        g.ellipse(px + Math.cos(la) * ll * 0.5, py + Math.sin(la) * ll * 0.5, ll * 0.55, ll * 0.2, la, 0, TAU);
        g.fill();
      }
    }
  }
}

export function leafShape(g, x, y, len, wid, ang, fill, vein) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.35, -wid, len, 0);
  g.quadraticCurveTo(len * 0.35, wid, 0, 0);
  g.fillStyle = fill; g.fill();
  if (vein) { g.strokeStyle = vein; g.lineWidth = Math.max(0.8, wid * 0.08); g.beginPath(); g.moveTo(len * 0.04, 0); g.lineTo(len * 0.92, 0); g.stroke(); }
  g.restore();
}

export function mushroom(g, x, y, s, cap, capDark, glow = false, seed = 1) {
  const R = new RNG(seed);
  const stemH = s * 0.9, stemW = s * 0.28;
  // stem
  const sg = g.createLinearGradient(x - stemW, 0, x + stemW, 0);
  sg.addColorStop(0, '#fff6e6'); sg.addColorStop(1, '#d9c3a6');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(x - stemW * 0.7, y);
  g.quadraticCurveTo(x - stemW * 0.45, y - stemH * 0.5, x - stemW * 0.5, y - stemH);
  g.lineTo(x + stemW * 0.5, y - stemH);
  g.quadraticCurveTo(x + stemW * 0.6, y - stemH * 0.5, x + stemW * 0.8, y);
  g.closePath(); g.fill();
  // cap
  if (glow) {
    const gr = g.createRadialGradient(x, y - stemH, 0, x, y - stemH, s * 1.6);
    gr.addColorStop(0, rgba(cap, 0.45)); gr.addColorStop(1, rgba(cap, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y - stemH, s * 1.6, 0, TAU); g.fill();
  }
  const cg = g.createLinearGradient(0, y - stemH - s * 0.7, 0, y - stemH + s * 0.1);
  cg.addColorStop(0, cap); cg.addColorStop(1, capDark);
  g.fillStyle = cg;
  g.beginPath();
  g.moveTo(x - s * 0.75, y - stemH + s * 0.05);
  g.bezierCurveTo(x - s * 0.8, y - stemH - s * 0.7, x + s * 0.8, y - stemH - s * 0.7, x + s * 0.75, y - stemH + s * 0.05);
  g.quadraticCurveTo(x, y - stemH - s * 0.12, x - s * 0.75, y - stemH + s * 0.05);
  g.fill();
  // spots
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 4; i++) {
    const a = R.range(-0.9, 0.9), d = R.range(0.2, 0.55);
    g.beginPath(); g.ellipse(x + Math.sin(a) * s * d * 1.2, y - stemH - s * 0.3 - Math.cos(a) * s * 0.12, s * 0.09, s * 0.06, 0, 0, TAU); g.fill();
  }
}

export function vine(g, x, y, len, color, leaf, seed) {
  const R = new RNG(seed);
  g.strokeStyle = color; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(x, y);
  let px = x, py = y;
  const pts = [];
  for (let i = 1; i <= 8; i++) {
    const ny = y + (len * i) / 8, nx = x + Math.sin(i * 0.9 + seed) * 6;
    g.quadraticCurveTo(px + (nx - px) * 0.5 + R.range(-4, 4), (py + ny) / 2, nx, ny);
    pts.push([nx, ny]); px = nx; py = ny;
  }
  g.stroke();
  for (const p of pts) {
    if (R.chance(0.85)) leafShape(g, p[0], p[1], R.range(8, 13), R.range(3, 5), R.range(0.3, 1.2) * R.sign() + Math.PI / 2, leaf);
  }
}

export function grassTuft(g, x, y, s, color, seed, color2) {
  const R = new RNG(seed);
  const n = R.int(5, 9);
  for (let i = 0; i < n; i++) {
    const bx = x + R.range(-s * 0.5, s * 0.5), h = s * R.range(0.5, 1.1), lean = R.range(-0.5, 0.5) * s;
    g.fillStyle = i % 2 && color2 ? color2 : color;
    g.beginPath(); g.moveTo(bx - 2.2, y); g.quadraticCurveTo(bx + lean * 0.3, y - h * 0.6, bx + lean, y - h); g.quadraticCurveTo(bx + lean * 0.3 + 1, y - h * 0.5, bx + 2.2, y); g.fill();
  }
}

export function flower(g, x, y, s, petal, center, stem = '#3f8f3a') {
  g.strokeStyle = stem; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2, y - s * 0.6, x, y - s); g.stroke();
  g.fillStyle = petal;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.16, y - s + Math.sin(a) * s * 0.16, s * 0.15, s * 0.1, a, 0, TAU); g.fill(); }
  g.fillStyle = center; g.beginPath(); g.arc(x, y - s, s * 0.09, 0, TAU); g.fill();
}

export function rock(g, x, y, s, color, hi, seed) {
  const R = new RNG(seed);
  const n = 7, pts = [];
  for (let i = 0; i < n; i++) { const a = Math.PI + (i / (n - 1)) * Math.PI; pts.push([x + Math.cos(a) * s * R.range(0.8, 1.1), y + Math.sin(a) * s * R.range(0.55, 0.8)]); }
  g.fillStyle = color; g.beginPath(); g.moveTo(x - s, y); for (const p of pts) g.lineTo(p[0], p[1]); g.lineTo(x + s, y); g.closePath(); g.fill();
  if (hi) { g.fillStyle = hi; g.beginPath(); g.ellipse(x - s * 0.25, y - s * 0.45, s * 0.35, s * 0.15, -0.2, 0, TAU); g.fill(); }
}

export function pillar(g, x, baseY, h, w, color, hi, dark, seed, broken = true) {
  const R = new RNG(seed);
  const blocks = Math.max(2, Math.round(h / (w * 0.9)));
  const bh = h / blocks;
  for (let i = 0; i < blocks; i++) {
    const y0 = baseY - (i + 1) * bh;
    const off = R.range(-2, 2);
    const ww = w * (i === blocks - 1 && broken ? R.range(0.75, 0.95) : 1);
    g.fillStyle = color; g.fillRect(x - ww / 2 + off, y0 + 1, ww, bh - 2);
    g.fillStyle = hi; g.fillRect(x - ww / 2 + off, y0 + 1, ww, Math.max(2, bh * 0.14));
    g.fillStyle = dark; g.fillRect(x + ww / 2 + off - ww * 0.22, y0 + 1, ww * 0.22, bh - 2);
  }
  if (broken) {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x - w / 2, baseY - h); g.lineTo(x - w * 0.2, baseY - h - w * 0.35); g.lineTo(x + w * 0.1, baseY - h - w * 0.1); g.lineTo(x + w * 0.4, baseY - h - w * 0.3); g.lineTo(x + w / 2, baseY - h); g.closePath(); g.fill();
  }
}

export function lightRay(g, w, h, color) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, rgba(color, 0.0)); gr.addColorStop(0.15, rgba(color, 0.55)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(w * 0.35, 0); g.lineTo(w * 0.65, 0); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
}

export function softEllipse(g, x, y, rx, ry, color, a) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
  g.restore();
}

export { mixHex, rgba };
