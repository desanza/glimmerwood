// World-card painting for The Bone Vaults (the first four cards are painted in js/art/menuart.js).
// Same size and framing as those: 244 x 150, rounded, soft vignette, dark outline.
import { bake, addTex, view } from '../engine/view.js';
import { RNG, TAU, rgba } from '../engine/util.js';

const W = 244, H = 150, FLOOR = 124;

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function glow(g, x, y, rx, ry, color, a) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
}
// an arched opening: straight sides from the floor up to the spring line, round top
function archPath(g, cx, half, spring) {
  g.beginPath(); g.moveTo(cx - half, FLOOR); g.lineTo(cx - half, spring); g.arc(cx, spring, half, Math.PI, 0); g.lineTo(cx + half, FLOOR); g.closePath();
}
function arch(g, cx, half, spring, lit) {
  // the stone frame, then the dark opening inside it
  archPath(g, cx, half + 7, spring);
  const st = g.createLinearGradient(cx - half, 0, cx + half, 0); st.addColorStop(0, '#77749c'); st.addColorStop(0.5, '#565478'); st.addColorStop(1, '#34324e');
  g.fillStyle = st; g.fill();
  g.strokeStyle = 'rgba(8,5,20,0.85)'; g.lineWidth = 1.4; g.stroke();
  for (let k = 0; k <= 6; k++) {                      // joints between the arch stones
    const a = Math.PI + (k / 6) * Math.PI;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * half, spring + Math.sin(a) * half); g.lineTo(cx + Math.cos(a) * (half + 7), spring + Math.sin(a) * (half + 7));
    g.strokeStyle = 'rgba(10,6,24,0.6)'; g.lineWidth = 1.1; g.stroke();
  }
  archPath(g, cx, half, spring);
  const dk = g.createLinearGradient(0, spring - half, 0, FLOOR); dk.addColorStop(0, '#05030e'); dk.addColorStop(1, lit ? '#103a44' : '#0b0a1c');
  g.fillStyle = dk; g.fill();
}
function torch(g, x, y) {
  glow(g, x, y - 6, 34, 34, '#ff8a2a', 0.5);
  g.fillStyle = '#2a2233'; g.fillRect(x - 1.6, y, 3.2, 13);                               // bracket
  g.fillStyle = '#4a3a2a'; g.beginPath(); g.moveTo(x - 4.5, y); g.lineTo(x + 4.5, y); g.lineTo(x + 2.5, y + 5); g.lineTo(x - 2.5, y + 5); g.closePath(); g.fill();
  g.fillStyle = '#ff7a22'; g.beginPath(); g.moveTo(x, y - 15); g.bezierCurveTo(x + 7, y - 6, x + 5, y, x, y); g.bezierCurveTo(x - 5, y, x - 7, y - 6, x, y - 15); g.fill();
  g.fillStyle = '#ffe07a'; g.beginPath(); g.moveTo(x, y - 9); g.bezierCurveTo(x + 3.4, y - 4, x + 2.6, y - 0.5, x, y - 0.5); g.bezierCurveTo(x - 2.6, y - 0.5, x - 3.4, y - 4, x, y - 9); g.fill();
}
function skull(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(1, 12.5, 13, 3, 0, 0, TAU); g.fill();
  const bone = g.createLinearGradient(-10, -12, 10, 12); bone.addColorStop(0, '#fbf6e6'); bone.addColorStop(1, '#b9ae96');
  g.fillStyle = bone;
  g.beginPath(); g.arc(0, -2, 10.5, 0, TAU); g.fill();                                     // cranium
  rr(g, -6.5, 3, 13, 9.5, 2.6); g.fill();                                                  // jaw
  g.strokeStyle = 'rgba(40,30,30,0.55)'; g.lineWidth = 0.9;
  for (const tx of [-3.2, 0, 3.2]) { g.beginPath(); g.moveTo(tx, 7.5); g.lineTo(tx, 12.5); g.stroke(); }
  g.fillStyle = '#140c1c';
  g.beginPath(); g.ellipse(-4.2, -1.5, 3.3, 3.8, 0.15, 0, TAU); g.fill(); g.beginPath(); g.ellipse(4.2, -1.5, 3.3, 3.8, -0.15, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(0, 2.2); g.lineTo(-1.7, 5.6); g.lineTo(1.7, 5.6); g.closePath(); g.fill();
  g.fillStyle = '#5ffbea'; g.beginPath(); g.arc(-4.2, -1.3, 1.1, 0, TAU); g.fill(); g.beginPath(); g.arc(4.2, -1.3, 1.1, 0, TAU); g.fill();
  g.restore();
}
function blade(g, x, y, rot) {                         // a sword standing in the floor, hilt up
  g.save(); g.translate(x, y); g.rotate(rot);
  const m = g.createLinearGradient(-2.6, 0, 2.6, 0); m.addColorStop(0, '#f4fbff'); m.addColorStop(0.5, '#aebfd6'); m.addColorStop(1, '#5c6a86');
  g.fillStyle = m; g.beginPath(); g.moveTo(-2.6, -34); g.lineTo(2.6, -34); g.lineTo(2.2, -2); g.lineTo(0, 2); g.lineTo(-2.2, -2); g.closePath(); g.fill();
  g.fillStyle = '#e2b25c'; rr(g, -9, -38, 18, 4.2, 1.6); g.fill();
  g.fillStyle = '#6a4326'; g.fillRect(-1.9, -48, 3.8, 10);
  g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, -50, 3, 0, TAU); g.fill();
  g.restore();
}
function crystal(g, x, y) {
  glow(g, x, y, 62, 62, '#3ff3e2', 0.55); glow(g, x, y, 24, 30, '#eafffb', 0.6);
  const pts = [[0, -22], [11, -5], [0, 22], [-11, -5]];
  const cg = g.createLinearGradient(x - 11, y - 22, x + 11, y + 22); cg.addColorStop(0, '#f2fffd'); cg.addColorStop(0.5, '#4ff0e0'); cg.addColorStop(1, '#0f8f96');
  g.fillStyle = cg; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py))); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(x - 11, y - 5); g.lineTo(x, y + 1); g.lineTo(x + 11, y - 5); g.moveTo(x, y - 22); g.lineTo(x, y + 22); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(x - 6.5, y - 6); g.lineTo(x - 1.5, y - 16); g.lineTo(x - 1.5, y - 3); g.closePath(); g.fill();
}

function paintCrypt(g) {
  const R = new RNG(11);
  const wall = g.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#0c0919'); wall.addColorStop(1, '#241c44');
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  // the vault wall: courses of stone, a few lighter blocks
  for (let row = 0, y = 2; y < FLOOR; row++, y += 13) {
    for (let x = (row % 2 ? -16 : 0); x < W; x += 32) {
      g.fillStyle = rgba('#8f8ac0', R.range(0.03, 0.13)); g.fillRect(x + 1, y + 1, 30, 11);
    }
  }
  glow(g, 122, 88, 128, 92, '#2fd8cc', 0.3);            // the crystal's light on the wall
  arch(g, 40, 21, 86, false); arch(g, 204, 21, 86, false); arch(g, 122, 31, 72, true);
  glow(g, 122, 110, 34, 34, '#3ff3e2', 0.35);
  // two pillars with torches between the arches
  for (const px of [81, 163]) {
    const pg = g.createLinearGradient(px - 9, 0, px + 9, 0); pg.addColorStop(0, '#6f6c94'); pg.addColorStop(0.45, '#4d4a6c'); pg.addColorStop(1, '#262440');
    g.fillStyle = pg; g.fillRect(px - 8, 30, 16, FLOOR - 30);
    g.fillStyle = '#7d7aa4'; rr(g, px - 11, 26, 22, 7, 2); g.fill(); g.fillStyle = '#3a3858'; rr(g, px - 11, FLOOR - 7, 22, 7, 2); g.fill();
    g.strokeStyle = 'rgba(8,5,20,0.5)'; g.lineWidth = 1; for (let y = 48; y < FLOOR - 8; y += 17) { g.beginPath(); g.moveTo(px - 8, y); g.lineTo(px + 8, y); g.stroke(); }
    torch(g, px, 62);
  }
  // the floor: dark slabs with a rim of glowing moss
  const fl = g.createLinearGradient(0, FLOOR, 0, H); fl.addColorStop(0, '#2a2548'); fl.addColorStop(1, '#0d0a1c');
  g.fillStyle = fl; g.fillRect(0, FLOOR, W, H - FLOOR);
  g.strokeStyle = 'rgba(8,5,20,0.6)'; g.lineWidth = 1; for (let x = -10; x < W; x += 38) { g.beginPath(); g.moveTo(x, FLOOR); g.lineTo(x - 9, H); g.stroke(); }
  glow(g, 122, FLOOR + 6, 84, 13, '#3ff3e2', 0.55);
  g.fillStyle = '#35c4b4'; g.fillRect(0, FLOOR - 1.2, W, 2.6);
  for (let x = 2; x < W; x += R.range(5, 11)) { g.fillStyle = R.range(0, 1) > 0.5 ? '#8af6e6' : '#2f9f96'; g.fillRect(x, FLOOR - 1.2 - R.range(1, 3.5), 1.6, 3.6); }
  crystal(g, 122, 92);
  for (let i = 0; i < 9; i++) { g.fillStyle = rgba('#d8fffa', R.range(0.45, 0.95)); const a = R.range(0, TAU), d = R.range(20, 52); g.fillRect(122 + Math.cos(a) * d, 90 + Math.sin(a) * d * 0.8, 1.5, 1.5); }
  blade(g, 204, FLOOR + 5, 0.14);
  skull(g, 40, FLOOR + 6, 1);
  // a bone by the skull, a pair of bats under the roof
  g.strokeStyle = '#d9d0b8'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 142); g.lineTo(78, 137); g.stroke();
  g.fillStyle = '#d9d0b8'; for (const [bx, by] of [[59, 142.6], [79, 136.6]]) { g.beginPath(); g.arc(bx, by - 1.6, 2.2, 0, TAU); g.arc(bx + 0.6, by + 1.6, 2.2, 0, TAU); g.fill(); }
  g.fillStyle = '#05030e';
  for (const [bx, by, s] of [[98, 22, 1], [150, 14, 0.75], [176, 30, 0.6]]) {
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx - 4 * s, by - 6 * s, bx - 11 * s, by - 2 * s); g.quadraticCurveTo(bx - 6 * s, by - 1 * s, bx - 5 * s, by + 3 * s);
    g.quadraticCurveTo(bx - 2 * s, by + 1 * s, bx, by + 4 * s); g.quadraticCurveTo(bx + 2 * s, by + 1 * s, bx + 5 * s, by + 3 * s);
    g.quadraticCurveTo(bx + 6 * s, by - 1 * s, bx + 11 * s, by - 2 * s); g.quadraticCurveTo(bx + 4 * s, by - 6 * s, bx, by); g.fill();
  }
}

export function ensureWorldArt(scene) {
  if (scene.textures.exists('m_world_crypt')) return;
  const S = Math.max(1.5, view.artScale);
  const c = bake(W, H, (g) => {
    g.save(); rr(g, 0, 0, W, H, 16); g.clip(); paintCrypt(g);
    const v = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 170); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,0,20,0.42)');
    g.fillStyle = v; g.fillRect(0, 0, W, H); g.restore();
    rr(g, 1, 1, W - 2, H - 2, 15); g.strokeStyle = 'rgba(20,8,4,0.9)'; g.lineWidth = 2.5; g.stroke();
  }, S);
  c.ox = W / 2; c.oy = H / 2;
  addTex(scene, 'm_world_crypt', c);
}
