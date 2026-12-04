// The Gobbler King: a giant crowned purple monster that chases Zip in level 3.
// Two frames: 0 = jaws wide open, 1 = chomp.
import { bake, addTex, view } from '../engine/view.js';
import { TAU } from '../engine/util.js';
import { makeKing3D } from '../art3d/things3d.js';

const OUT = '#2a1630';
function ol(g, path, fill, lw = 5) { g.beginPath(); path(g); g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fill; g.fill(); }

function drawKing(g, open) {
  g.save();
  g.translate(150, 170);
  // back spikes
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * 0.95 + k * 0.33, r0 = 96, r1 = 150 - Math.abs(k - 3) * 6;
    ol(g, (q) => { q.moveTo(Math.cos(a - 0.12) * r0 - 20, Math.sin(a - 0.12) * r0); q.lineTo(Math.cos(a) * r1 - 20, Math.sin(a) * r1); q.lineTo(Math.cos(a + 0.12) * r0 - 20, Math.sin(a + 0.12) * r0); q.closePath(); }, k % 2 ? '#ff5a7a' : '#ff9a4a', 5);
  }
  // body
  const bg = g.createRadialGradient(-30, -50, 10, 0, 0, 140);
  bg.addColorStop(0, '#c08aff'); bg.addColorStop(0.45, '#7a3ad8'); bg.addColorStop(1, '#3c1488');
  ol(g, (q) => q.ellipse(-10, 0, 128, 112, 0, 0, TAU), bg, 6);
  // belly spots
  g.fillStyle = 'rgba(90,210,255,0.45)';
  for (const [x, y, r] of [[-90, 30, 12], [-70, 62, 8], [-104, -6, 7], [-50, 80, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  // reaching arm with claws
  ol(g, (q) => { q.save(); q.translate(70, 60); q.rotate(-0.25); q.ellipse(30, 0, 44, 17, 0, 0, TAU); q.restore(); }, '#7a3ad8', 5);
  for (let c = 0; c < 3; c++) ol(g, (q) => { const x = 110 + c * 6, y = 30 + c * 12; q.moveTo(x, y); q.lineTo(x + 22, y - 4 + c * 3); q.lineTo(x + 2, y + 9); q.closePath(); }, '#fff3d6', 3);
  // jaws
  const jaw = open ? 1 : 0.18;
  ol(g, (q) => { q.moveTo(-6, -4); q.quadraticCurveTo(70, -40 - 26 * jaw, 122, -18 - 20 * jaw); q.quadraticCurveTo(110, 10 + 60 * jaw, 40, 30 + 60 * jaw); q.quadraticCurveTo(0, 30, -6, -4); }, '#6a0f34', 5);
  if (open) {
    g.fillStyle = '#ff6a9a'; g.beginPath(); g.ellipse(52, 34 + 26 * jaw, 34, 14, -0.2, 0, TAU); g.fill();
    g.fillStyle = '#3a0618'; g.beginPath(); g.ellipse(46, 8, 26, 18, -0.2, 0, TAU); g.fill();
  }
  // teeth: top row along the upper lip, bottom row along the lower jaw
  g.fillStyle = '#ffffff'; g.strokeStyle = OUT; g.lineWidth = 3;
  for (let k = 0; k < 6; k++) {
    const t = 0.15 + k * 0.15, x = -6 + (122 - -6) * t, yTop = -4 + (-18 - 20 * jaw + 4) * t - Math.sin(t * Math.PI) * 18 * (0.6 + jaw);
    g.beginPath(); g.moveTo(x - 7, yTop); g.lineTo(x, yTop + 17); g.lineTo(x + 7, yTop); g.closePath(); g.stroke(); g.fill();
    const yb = 30 + 60 * jaw - (60 * jaw + 30) * t * 0.6;
    g.beginPath(); g.moveTo(x - 6, yb); g.lineTo(x, yb - 15); g.lineTo(x + 6, yb); g.closePath(); g.stroke(); g.fill();
  }
  // eyes (angry)
  for (const [x, y, r] of [[-30, -66, 26], [22, -74, 30]]) {
    ol(g, (q) => q.arc(x, y, r, 0, TAU), '#ffffff', 4.5);
    g.fillStyle = '#ffcf3a'; g.beginPath(); g.arc(x + r * 0.35, y + r * 0.15, r * 0.55, 0, TAU); g.fill();
    g.fillStyle = '#16102a'; g.beginPath(); g.arc(x + r * 0.42, y + r * 0.18, r * 0.3, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * 0.25, y - r * 0.1, r * 0.13, 0, TAU); g.fill();
    g.strokeStyle = OUT; g.lineWidth = 7; g.beginPath(); g.moveTo(x - r * 1.0, y - r * 1.15); g.lineTo(x + r * 0.95, y - r * 0.55); g.stroke();
  }
  // crown
  g.save(); g.translate(-4, -124); g.rotate(-0.12);
  ol(g, (q) => { q.moveTo(-52, 18); q.lineTo(-58, -30); q.lineTo(-30, -6); q.lineTo(-10, -44); q.lineTo(10, -8); q.lineTo(34, -40); q.lineTo(52, -4); q.lineTo(58, -30); q.lineTo(54, 18); q.closePath(); }, '#ffd23f', 5);
  g.fillStyle = '#fff3a0'; g.beginPath(); g.moveTo(-50, 10); g.lineTo(52, 10); g.lineTo(52, 15); g.lineTo(-50, 15); g.fill();
  for (const [x, c] of [[-26, '#ff4a7a'], [0, '#4ad8ff'], [28, '#7aff6a']]) { ol(g, (q) => q.arc(x, 4, 7, 0, TAU), c, 3); }
  g.restore();
  g.restore();
}

export function makeKing(scene) {
  if (scene.textures.exists('king')) return;
  if (makeKing3D(scene)) return;
  const W = 300, H = 300, s = view.artScale;
  const c = bake(W * 2, H, (g) => { drawKing(g, true); g.save(); g.translate(W, 0); drawKing(g, false); g.restore(); }, s);
  c.ox = 150; c.oy = 280; c.lw = W; c.lh = H;
  addTex(scene, 'king', c);
  const tex = scene.textures.get('king');
  for (let i = 0; i < 2; i++) tex.add(i, 0, Math.round(i * W * s), 0, Math.round(W * s), Math.round(H * s));
}
