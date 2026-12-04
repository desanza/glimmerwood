// Entity + effect textures, all drawn in code and registered with Phaser.
import { bake, addTex } from '../engine/view.js';
import { make3DSprites } from '../art3d/things3d.js';
import { TAU, rgba, RNG } from '../engine/util.js';

const OUT = '#2a1630';
function ol(g, path, fill, lw = 3.2) { g.beginPath(); path(g); g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fill; g.fill(); }
function glowDisc(g, x, y, r, color, a = 0.6) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function eyeball(g, x, y, r, lookX = 0.3, lookY = 0.1, angry = false) {
  ol(g, (q) => q.arc(x, y, r, 0, TAU), '#ffffff', 2.6);
  g.fillStyle = '#3ab0ff'; g.beginPath(); g.arc(x + r * lookX, y + r * lookY, r * 0.55, 0, TAU); g.fill();
  g.fillStyle = '#16102a'; g.beginPath(); g.arc(x + r * lookX, y + r * lookY, r * 0.3, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * lookX - r * 0.15, y + r * lookY - r * 0.2, r * 0.14, 0, TAU); g.fill();
  if (angry) { g.strokeStyle = OUT; g.lineWidth = 3; g.beginPath(); g.moveTo(x - r * 1.0, y - r * 0.95); g.lineTo(x + r * 0.9, y - r * 0.5); g.stroke(); }
}

// Sheet: frames side by side; returns key. meta frames have logical size fw x fh with anchor ox, oy.
function sheet(scene, key, fw, fh, n, ox, oy, drawFrame, scale) {
  const c = bake(fw * n, fh, (g) => { for (let i = 0; i < n; i++) { g.save(); g.translate(i * fw, 0); drawFrame(g, i); g.restore(); } }, scale);
  c.ox = ox; c.oy = oy; c.lw = fw; c.lh = fh;
  addTex(scene, key, c);
  const tex = scene.textures.get(key);
  const s = c.s;
  for (let i = 0; i < n; i++) tex.add(i, 0, Math.round(i * fw * s), 0, Math.round(fw * s), Math.round(fh * s));
  return key;
}

export function makeSprites(scene) {
  const S = 2; // extra-crisp for small things

  // ---------- particles ----------
  const glow = (key, color, inner = '#ffffff') => { const c = bake(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, rgba(inner, 1)); gr.addColorStop(0.25, rgba(color, 0.8)); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }, 1); c.ox = 32; c.oy = 32; addTex(scene, key, c); };
  glow('glowGold', '#ffd250'); glow('glowWhite', '#ffffff'); glow('glowPink', '#ff78be'); glow('glowCyan', '#78f0ff');
  glow('glowOrange', '#ff8c28', '#fff0c8'); glow('glowGreen', '#aaff78'); glow('glowPurple', '#be78ff'); glow('glowBlue', '#4aa8ff', '#e6f6ff');
  let c;
  c = bake(48, 48, (g) => { const gr = g.createRadialGradient(24, 24, 2, 24, 24, 24); gr.addColorStop(0, 'rgba(255,252,240,0.95)'); gr.addColorStop(0.6, 'rgba(245,238,220,0.6)'); gr.addColorStop(1, 'rgba(245,238,220,0)'); g.fillStyle = gr; g.beginPath(); g.arc(24, 24, 24, 0, TAU); g.fill(); }, 1.5); c.ox = 24; c.oy = 24; addTex(scene, 'dust', c);
  c = bake(40, 40, (g) => { g.translate(20, 20); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 20); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,240,170,0.8)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 === 0 ? 20 : 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }, 1.5); c.ox = 20; c.oy = 20; addTex(scene, 'spark', c);
  c = bake(36, 36, (g) => { g.translate(18, 18); g.fillStyle = '#fff4b0'; g.strokeStyle = OUT; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 === 0 ? 16 : 7; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill(); }, S); c.ox = 18; c.oy = 18; addTex(scene, 'star', c);
  const leaf = (key, fill, vein) => { const c2 = bake(24, 14, (g) => { g.translate(12, 7); g.fillStyle = fill; g.beginPath(); g.moveTo(-11, 0); g.quadraticCurveTo(0, -9, 11, 0); g.quadraticCurveTo(0, 9, -11, 0); g.fill(); g.strokeStyle = vein; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); }, S); c2.ox = 12; c2.oy = 7; addTex(scene, key, c2); };
  leaf('leafGreen', '#7fd34a', '#4e9a2c'); leaf('leafOrange', '#ff9a3c', '#c8561c');
  c = bake(14, 10, (g) => { g.fillStyle = '#ffd1e6'; g.beginPath(); g.ellipse(7, 5, 6.5, 4, 0, 0, TAU); g.fill(); g.fillStyle = '#ff9cc7'; g.beginPath(); g.ellipse(5, 5, 3, 2, 0, 0, TAU); g.fill(); }, S); c.ox = 7; c.oy = 5; addTex(scene, 'petal', c);
  c = bake(16, 16, (g) => { g.fillStyle = 'rgba(210,245,255,0.95)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(16, 10); g.lineTo(5, 16); g.lineTo(0, 6); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(8, 2); g.lineTo(11, 8); g.lineTo(6, 10); g.closePath(); g.fill(); }, S); c.ox = 8; c.oy = 8; addTex(scene, 'shard', c);
  c = bake(16, 16, (g) => { g.fillStyle = '#8f8a86'; g.beginPath(); g.moveTo(3, 2); g.lineTo(13, 1); g.lineTo(15, 10); g.lineTo(8, 15); g.lineTo(1, 11); g.closePath(); g.fill(); g.fillStyle = '#b8b2aa'; g.beginPath(); g.moveTo(4, 3); g.lineTo(12, 2); g.lineTo(9, 7); g.closePath(); g.fill(); }, S); c.ox = 8; c.oy = 8; addTex(scene, 'rock', c);
  c = bake(64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 28, 0, TAU); g.stroke(); }, 1.5); c.ox = 32; c.oy = 32; addTex(scene, 'ring', c);
  c = bake(80, 24, (g) => { const gr = g.createLinearGradient(0, 0, 80, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 12); g.quadraticCurveTo(40, 0, 80, 8); g.lineTo(80, 16); g.quadraticCurveTo(40, 24, 0, 12); g.fill(); }, 1.5); c.ox = 80; c.oy = 12; addTex(scene, 'swoosh', c);

  // ---------- golden acorn (collectible) ----------
  c = bake(48, 52, (g) => {
    glowDisc(g, 24, 28, 24, '#ffd24a', 0.55);
    g.translate(24, 28);
    // nut
    const ng = g.createRadialGradient(-4, -2, 1, 0, 2, 13);
    ng.addColorStop(0, '#fffbe0'); ng.addColorStop(0.35, '#ffd84a'); ng.addColorStop(1, '#e8901c');
    ol(g, (q) => { q.moveTo(-9.5, -3); q.quadraticCurveTo(-10, 9, 0, 14); q.quadraticCurveTo(10, 9, 9.5, -3); q.closePath(); }, ng, 2.6);
    // cap
    const cg = g.createLinearGradient(0, -12, 0, -1);
    cg.addColorStop(0, '#c97a2a'); cg.addColorStop(1, '#8a4a1a');
    ol(g, (q) => { q.moveTo(-11.5, -2); q.quadraticCurveTo(-12, -13, 0, -13); q.quadraticCurveTo(12, -13, 11.5, -2); q.quadraticCurveTo(0, 1, -11.5, -2); }, cg, 2.6);
    g.strokeStyle = 'rgba(255,220,150,0.6)'; g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4 - 2, -11); g.lineTo(i * 4 + 2, -3); g.stroke(); }
    ol(g, (q) => { q.moveTo(-1, -13); q.quadraticCurveTo(0, -19, 4, -19); }, 'rgba(0,0,0,0)', 3);
    g.strokeStyle = '#8a4a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-1, -13); g.quadraticCurveTo(0, -19, 4, -19); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(-4.5, 2, 2.2, 4, 0.3, 0, TAU); g.fill();
  }, S); c.ox = 24; c.oy = 28; addTex(scene, 'acorn', c);
  c = bake(30, 30, (g) => {
    g.translate(15, 16);
    ol(g, (q) => { q.moveTo(-8, -2); q.quadraticCurveTo(-8.5, 8, 0, 12); q.quadraticCurveTo(8.5, 8, 8, -2); q.closePath(); }, '#ffcf3a', 2.4);
    ol(g, (q) => { q.moveTo(-10, -1); q.quadraticCurveTo(-10, -11, 0, -11); q.quadraticCurveTo(10, -11, 10, -1); q.quadraticCurveTo(0, 1.5, -10, -1); }, '#a8601e', 2.4);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-3.5, 2, 1.8, 3, 0.3, 0, TAU); g.fill();
  }, S); c.ox = 15; c.oy = 16; addTex(scene, 'icon_acorn', c);

  // big crystal gem worth 5
  c = bake(64, 64, (g) => {
    glowDisc(g, 32, 32, 32, '#ff7ad8', 0.6);
    g.translate(32, 32);
    const pts = [[0, -18], [14, -6], [10, 14], [-10, 14], [-14, -6]];
    ol(g, (q) => { q.moveTo(pts[0][0], pts[0][1]); for (const p of pts) q.lineTo(p[0], p[1]); q.closePath(); }, '#ff6ac0', 2.8);
    g.fillStyle = '#ffb8e6'; g.beginPath(); g.moveTo(0, -18); g.lineTo(14, -6); g.lineTo(0, -2); g.lineTo(-14, -6); g.closePath(); g.fill();
    g.fillStyle = '#c23a90'; g.beginPath(); g.moveTo(0, -2); g.lineTo(10, 14); g.lineTo(-10, 14); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.moveTo(-6, -10); g.lineTo(-2, -12); g.lineTo(-8, -5); g.closePath(); g.fill();
  }, S); c.ox = 32; c.oy = 32; addTex(scene, 'gem', c);

  // heart
  const heartPath = (q, s) => { q.moveTo(0, s * 0.9); q.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.45); q.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.9); };
  c = bake(52, 52, (g) => { glowDisc(g, 26, 26, 26, '#ff5a7a', 0.5); g.translate(26, 27); const hg = g.createRadialGradient(-4, -6, 1, 0, 0, 16); hg.addColorStop(0, '#ffb0c0'); hg.addColorStop(0.5, '#ff4a6a'); hg.addColorStop(1, '#c8203f'); ol(g, (q) => heartPath(q, 13), hg, 2.8); g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(-5.5, -5, 2.6, 3.6, -0.6, 0, TAU); g.fill(); }, S); c.ox = 26; c.oy = 26; addTex(scene, 'heart', c);
  c = bake(32, 30, (g) => { g.translate(16, 15); ol(g, (q) => heartPath(q, 11), '#ff4a6a', 2.6); g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(-4.5, -4, 2, 3, -0.6, 0, TAU); g.fill(); }, S); c.ox = 16; c.oy = 15; addTex(scene, 'icon_heart', c);
  c = bake(32, 30, (g) => { g.translate(16, 15); ol(g, (q) => heartPath(q, 11), 'rgba(40,20,50,0.55)', 2.6); }, S); c.ox = 16; c.oy = 15; addTex(scene, 'icon_heart_empty', c);

  // ---------- captive jar (hangs from chain; anchor = top hook) ----------
  c = bake(56, 76, (g) => {
    g.translate(28, 0);
    glowDisc(g, 0, 44, 30, '#9af0ff', 0.45);
    ol(g, (q) => { q.arc(0, 5, 5, 0, TAU); }, '#c99a3a', 2.4);
    g.fillStyle = OUT; g.fillRect(-1, 8, 2, 5);
    ol(g, (q) => { q.moveTo(-14, 13); q.lineTo(14, 13); q.lineTo(16, 20); q.lineTo(-16, 20); q.closePath(); }, '#7a4a2a', 2.6);
    // glass body
    const gg = g.createLinearGradient(-18, 0, 18, 0);
    gg.addColorStop(0, 'rgba(170,240,255,0.55)'); gg.addColorStop(0.5, 'rgba(220,252,255,0.35)'); gg.addColorStop(1, 'rgba(120,200,240,0.6)');
    ol(g, (q) => { q.moveTo(-15, 20); q.bezierCurveTo(-22, 34, -21, 62, -12, 70); q.lineTo(12, 70); q.bezierCurveTo(21, 62, 22, 34, 15, 20); q.closePath(); }, gg, 2.8);
    // tiny captives inside
    const critter = (x, y, col) => {
      glowDisc(g, x, y, 10, col, 0.7);
      ol(g, (q) => q.arc(x, y, 6, 0, TAU), col, 2);
      g.fillStyle = OUT; g.beginPath(); g.arc(x - 2, y - 1, 1.2, 0, TAU); g.arc(x + 2, y - 1, 1.2, 0, TAU); g.fill();
      g.strokeStyle = OUT; g.lineWidth = 1; g.beginPath(); g.arc(x, y + 1.5, 1.6, 0.2, Math.PI - 0.2); g.stroke();
    };
    critter(-6, 56, '#ffe36a'); critter(6, 52, '#9ef07a'); critter(0, 40, '#ff9ad6');
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(-10, 38, 2.5, 10, 0.1, 0, TAU); g.fill();
    ol(g, (q) => { q.moveTo(-12, 70); q.lineTo(12, 70); q.lineTo(9, 75); q.lineTo(-9, 75); q.closePath(); }, '#7a4a2a', 2.4);
  }, S); c.ox = 28; c.oy = 0; addTex(scene, 'jar', c);
  c = bake(10, 16, (g) => { g.strokeStyle = OUT; g.lineWidth = 4; g.beginPath(); g.ellipse(5, 8, 3, 6, 0, 0, TAU); g.stroke(); g.strokeStyle = '#a8a2a8'; g.lineWidth = 2; g.beginPath(); g.ellipse(5, 8, 3, 6, 0, 0, TAU); g.stroke(); }, S); c.ox = 5; c.oy = 0; addTex(scene, 'chain', c);
  sheet(scene, 'critter', 24, 24, 3, 12, 12, (g, i) => {
    const col = ['#ffe36a', '#9ef07a', '#ff9ad6'][i];
    glowDisc(g, 12, 12, 12, col, 0.6);
    ol(g, (q) => q.arc(12, 12, 6.5, 0, TAU), col, 2);
    g.fillStyle = OUT; g.beginPath(); g.arc(10, 11, 1.3, 0, TAU); g.arc(14, 11, 1.3, 0, TAU); g.fill();
    g.strokeStyle = OUT; g.lineWidth = 1; g.beginPath(); g.arc(12, 13.5, 2, 0.2, Math.PI - 0.2); g.stroke();
    g.fillStyle = '#7fd34a'; g.beginPath(); g.ellipse(14, 5, 3.5, 1.6, -0.6, 0, TAU); g.fill();
  }, S);

  // ---------- enemies ----------
  // Blinker: red one-eyed horned blob (walker). 4 walk frames + 1 squashed.
  sheet(scene, 'blinker', 72, 64, 5, 36, 62, (g, i) => {
    const squashed = i === 4;
    const ph = (i / 4) * TAU;
    const by = squashed ? 54 : 34 + Math.sin(ph * 2) * 1.5;
    g.save(); g.translate(36, by);
    if (squashed) g.scale(1.35, 0.45);
    // feet
    if (!squashed) for (const [fx, k] of [[-12, 0], [12, Math.PI]]) {
      const lift = Math.max(0, Math.sin(ph + k)) * 5;
      ol(g, (q) => q.ellipse(fx + Math.cos(ph + k) * 3, 24 - lift, 7, 4.5, 0, 0, TAU), '#a8203a', 2.6);
    }
    // horns
    ol(g, (q) => { q.moveTo(-14, -14); q.quadraticCurveTo(-24, -26, -18, -34); q.quadraticCurveTo(-12, -24, -6, -19); q.closePath(); }, '#ffe9c8', 2.6);
    ol(g, (q) => { q.moveTo(14, -14); q.quadraticCurveTo(24, -26, 18, -34); q.quadraticCurveTo(12, -24, 6, -19); q.closePath(); }, '#ffe9c8', 2.6);
    const bg = g.createRadialGradient(-8, -10, 2, 0, 0, 26);
    bg.addColorStop(0, '#ff8a8a'); bg.addColorStop(0.5, '#f03a4a'); bg.addColorStop(1, '#a8183a');
    ol(g, (q) => q.ellipse(0, 0, 23, 21, 0, 0, TAU), bg, 3.2);
    // spots
    g.fillStyle = 'rgba(255,190,200,0.55)';
    g.beginPath(); g.arc(-14, 6, 3, 0, TAU); g.arc(15, 9, 2.4, 0, TAU); g.arc(-6, 14, 2, 0, TAU); g.fill();
    if (!squashed) {
      eyeball(g, 3, -4, 10, 0.35, 0.05, false);
      // grin with teeth
      g.fillStyle = '#5a0f22'; g.beginPath(); g.moveTo(-9, 9); g.quadraticCurveTo(3, 19, 15, 8); g.quadraticCurveTo(3, 13, -9, 9); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-3, 11); g.lineTo(-1, 15); g.lineTo(1, 11.6); g.fill(); g.beginPath(); g.moveTo(6, 11.6); g.lineTo(8, 15); g.lineTo(10, 11); g.fill();
    } else {
      g.strokeStyle = OUT; g.lineWidth = 3; g.beginPath(); g.moveTo(-4, -4); g.lineTo(6, 4); g.moveTo(6, -4); g.lineTo(-4, 4); g.stroke();
    }
    g.restore();
  }, 1.5);

  // Gobbler: purple big-mouth spiky monster (can't be stomped: spikes on head). 4 frames.
  sheet(scene, 'gobbler', 84, 84, 4, 42, 82, (g, i) => {
    const ph = (i / 4) * TAU;
    g.save(); g.translate(42, 50 + Math.sin(ph * 2) * 1.5);
    for (const [fx, k] of [[-14, 0], [14, Math.PI]]) { const lift = Math.max(0, Math.sin(ph + k)) * 5; ol(g, (q) => q.ellipse(fx, 28 - lift, 8, 5, 0, 0, TAU), '#5a2a8a', 2.6); }
    // spikes
    for (let k = -3; k <= 3; k++) {
      const a = -Math.PI / 2 + k * 0.32, r0 = 22, r1 = 36 - Math.abs(k) * 2.5;
      ol(g, (q) => { q.moveTo(Math.cos(a - 0.14) * r0, Math.sin(a - 0.14) * r0); q.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); q.lineTo(Math.cos(a + 0.14) * r0, Math.sin(a + 0.14) * r0); q.closePath(); }, k % 2 ? '#ff5a7a' : '#ff8a4a', 2.4);
    }
    const bg = g.createRadialGradient(-8, -10, 2, 0, 0, 30);
    bg.addColorStop(0, '#b27aff'); bg.addColorStop(0.5, '#7a3ad8'); bg.addColorStop(1, '#4a1a98');
    ol(g, (q) => q.ellipse(0, 2, 27, 26, 0, 0, TAU), bg, 3.2);
    g.fillStyle = 'rgba(80,200,255,0.5)'; g.beginPath(); g.arc(-17, 10, 3.5, 0, TAU); g.arc(-10, 18, 2.5, 0, TAU); g.arc(16, 15, 3, 0, TAU); g.fill();
    // arms waving
    const wave = Math.sin(ph) * 0.3;
    ol(g, (q) => { q.save(); q.translate(-24, 2); q.rotate(-0.6 + wave); q.ellipse(-8, 0, 10, 4.5, 0, 0, TAU); q.restore(); }, '#7a3ad8', 2.6);
    ol(g, (q) => { q.save(); q.translate(24, 2); q.rotate(0.6 - wave); q.ellipse(8, 0, 10, 4.5, 0, 0, TAU); q.restore(); }, '#7a3ad8', 2.6);
    // eyes
    eyeball(g, -7, -12, 8, 0.4, 0.1); eyeball(g, 9, -13, 9, 0.4, 0.1);
    // big mouth
    const open = 0.6 + Math.sin(ph * 2) * 0.25;
    ol(g, (q) => { q.moveTo(-16, 0); q.quadraticCurveTo(2, 22 * open + 4, 20, 0); q.quadraticCurveTo(2, 5, -16, 0); }, '#7a0f3a', 2.6);
    g.fillStyle = '#ff6a9a'; g.beginPath(); g.ellipse(2, 3 + 12 * open, 7, 4, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    for (let k = 0; k < 4; k++) { const tx = -10 + k * 8; g.beginPath(); g.moveTo(tx, 1.5); g.lineTo(tx + 3, 7); g.lineTo(tx + 6, 2); g.fill(); }
    g.restore();
  }, 1.5);

  // Whirlie: flying propeller eyeball critter. 3 frames (propeller blur)
  sheet(scene, 'whirlie', 76, 76, 3, 38, 44, (g, i) => {
    g.save(); g.translate(38, 44);
    // propeller
    g.strokeStyle = OUT; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, -28); g.stroke();
    const pw = [30, 12, 26][i];
    ol(g, (q) => q.ellipse(0, -30, pw, 4.2, 0, 0, TAU), 'rgba(255,240,200,0.85)', 2.2);
    ol(g, (q) => q.arc(0, -30, 3.5, 0, TAU), '#e0a83a', 2);
    // body
    const bg = g.createRadialGradient(-5, -6, 2, 0, 0, 20);
    bg.addColorStop(0, '#ffd08a'); bg.addColorStop(0.6, '#d8892a'); bg.addColorStop(1, '#8a4a1a');
    ol(g, (q) => q.arc(0, 0, 18, 0, TAU), bg, 3);
    // metal band + rivets
    g.fillStyle = '#6a4a3a'; g.fillRect(-18, 6, 36, 5);
    g.fillStyle = '#e0c08a'; for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(k * 7, 8.5, 1.4, 0, TAU); g.fill(); }
    eyeball(g, 0, -3, 9.5, 0.1, 0.25, true);
    // little legs
    ol(g, (q) => { q.moveTo(-8, 16); q.lineTo(-12, 24); }, 'rgba(0,0,0,0)', 3);
    g.strokeStyle = '#6a4a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, 16); g.lineTo(-12, 24); g.moveTo(8, 16); g.lineTo(12, 24); g.stroke();
    ol(g, (q) => { q.arc(-12, 25, 2.5, 0, TAU); q.moveTo(14.5, 25); q.arc(12, 25, 2.5, 0, TAU); }, '#e0a83a', 2);
    g.restore();
  }, 1.5);

  // ---------- rune bounce pad (anchor bottom centre) ----------
  sheet(scene, 'pad', 96, 56, 2, 48, 54, (g, i) => {
    g.translate(48, 54);
    const on = i === 1;
    glowDisc(g, 0, -16, on ? 46 : 34, '#5ac8ff', on ? 0.75 : 0.45);
    ol(g, (q) => { q.moveTo(-34, 0); q.lineTo(-30, -14); q.lineTo(30, -14); q.lineTo(34, 0); q.closePath(); }, '#6f7c8a', 3);
    g.fillStyle = '#9aa8b5'; g.fillRect(-30, -14, 60, 4);
    ol(g, (q) => q.ellipse(0, -15, 28, 7, 0, 0, TAU), '#3a4655', 2.6);
    g.strokeStyle = on ? '#e6fbff' : '#7fe0ff'; g.lineWidth = 2.2;
    g.beginPath(); for (let a = 0; a < TAU * 2; a += 0.25) { const r = 2 + a * 2.6; g.lineTo(Math.cos(a) * r, -15 + Math.sin(a) * r * 0.25); } g.stroke();
    // rune notches
    g.fillStyle = '#7fe0ff'; for (const x of [-22, -8, 8, 22]) g.fillRect(x - 2, -9, 4, 4);
  }, S);

  // ---------- checkpoint totem: flag banner on a pole (anchor bottom centre) ----------
  sheet(scene, 'flag', 70, 120, 2, 18, 118, (g, i) => {
    g.translate(18, 118);
    const on = i === 1;
    if (on) glowDisc(g, 20, -82, 40, '#ffe36a', 0.5);
    ol(g, (q) => q.ellipse(0, -2, 13, 5, 0, 0, TAU), '#8f9aa5', 2.4);
    ol(g, (q) => q.rect(-3, -110, 6, 108), '#8a5a2a', 2.4);
    ol(g, (q) => q.arc(0, -112, 5, 0, TAU), on ? '#ffd84a' : '#b0a090', 2.4);
    const col = on ? '#ff5a8a' : '#7a7f8f';
    ol(g, (q) => { q.moveTo(3, -104); q.quadraticCurveTo(24, -98, 46, -102); q.lineTo(38, -86); q.lineTo(48, -70); q.quadraticCurveTo(24, -74, 3, -68); q.closePath(); }, col, 2.6);
    // acorn emblem
    g.fillStyle = on ? '#ffe36a' : '#a5a9b5';
    g.beginPath(); g.arc(22, -84, 6, 0, TAU); g.fill();
    g.fillStyle = on ? '#a8601e' : '#6a6e7a'; g.beginPath(); g.ellipse(22, -89, 7, 3.5, 0, Math.PI, TAU); g.fill();
  }, S);

  // ---------- goal: sky gate arch (anchor bottom centre) ----------
  c = bake(240, 300, (g) => {
    g.translate(120, 300);
    glowDisc(g, 0, -140, 120, '#ffe9a0', 0.55);
    const stone = (x, y, w, h) => { const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#d7dee4'); gr.addColorStop(1, '#7c8a96'); ol(g, (q) => { if (q.roundRect) q.roundRect(x, y, w, h, 5); else q.rect(x, y, w, h); }, gr, 2.8); };
    for (let k = 0; k < 5; k++) { stone(-104, -48 - k * 46, 40, 44); stone(64, -48 - k * 46, 40, 44); }
    // arch keystones
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI + (k / 6) * Math.PI;
      const x = Math.cos(a) * 84, y = -232 + Math.sin(a) * 70;
      g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
      stone(-20, -18, 40, 36); g.restore();
    }
    // inner portal
    const pg = g.createRadialGradient(0, -140, 10, 0, -140, 90);
    pg.addColorStop(0, 'rgba(255,255,240,0.95)'); pg.addColorStop(0.4, 'rgba(255,226,120,0.75)'); pg.addColorStop(1, 'rgba(255,180,80,0.15)');
    g.fillStyle = pg;
    g.beginPath(); g.moveTo(-62, 0); g.lineTo(-62, -232); g.quadraticCurveTo(0, -306, 62, -232); g.lineTo(62, 0); g.closePath(); g.fill();
    // moss + vines
    g.fillStyle = '#8ad84a';
    for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(-90 + k * 22, -296 + Math.abs(k - 4) * 9, 14, 6, 0, 0, TAU); g.fill(); }
    g.strokeStyle = '#3f8f3a'; g.lineWidth = 2.4;
    for (const vx of [-96, -70, 74, 98]) { g.beginPath(); g.moveTo(vx, -280); g.quadraticCurveTo(vx + 8, -230, vx - 4, -170); g.stroke(); }
  }, 1.5); c.ox = 120; c.oy = 300; addTex(scene, 'gate', c);

  // ---------- sign (anchor bottom centre) ----------
  c = bake(120, 110, (g) => {
    g.translate(60, 110);
    ol(g, (q) => q.rect(-4, -60, 8, 60), '#7a4a26', 2.4);
    const bg = g.createLinearGradient(0, -100, 0, -52); bg.addColorStop(0, '#e2b27a'); bg.addColorStop(1, '#b47a42');
    ol(g, (q) => { if (q.roundRect) q.roundRect(-54, -104, 108, 52, 8); else q.rect(-54, -104, 108, 52); }, bg, 3);
    g.strokeStyle = 'rgba(90,50,20,0.35)'; g.lineWidth = 1.5;
    for (const y of [-90, -76, -64]) { g.beginPath(); g.moveTo(-50, y); g.lineTo(50, y + 2); g.stroke(); }
    g.fillStyle = '#5a3a1a'; for (const [x, y] of [[-46, -98], [46, -98], [-46, -58], [46, -58]]) { g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill(); }
  }, S); c.ox = 60; c.oy = 110; addTex(scene, 'sign', c);

  // ---------- breakable rune block (48x48, anchor top-left) ----------
  c = bake(48, 48, (g) => {
    const gr = g.createLinearGradient(0, 0, 48, 48); gr.addColorStop(0, '#d8c0a0'); gr.addColorStop(1, '#8a6a52');
    ol(g, (q) => { if (q.roundRect) q.roundRect(2, 2, 44, 44, 6); else q.rect(2, 2, 44, 44); }, gr, 3);
    g.strokeStyle = '#4a2a1a'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(10, 4); g.lineTo(18, 18); g.lineTo(12, 30); g.moveTo(18, 18); g.lineTo(32, 22); g.lineTo(40, 12); g.moveTo(32, 22); g.lineTo(34, 42); g.stroke();
    g.fillStyle = 'rgba(255,240,180,0.9)'; g.beginPath(); g.arc(24, 24, 4, 0, TAU); g.fill();
  }, S); c.ox = 0; c.oy = 0; addTex(scene, 'breakable', c);

  // ---------- crumbling slab (48 x 26, anchor top-left) ----------
  c = bake(48, 26, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 26); gr.addColorStop(0, '#c8b49a'); gr.addColorStop(1, '#7a6050');
    ol(g, (q) => { q.moveTo(2, 2); q.lineTo(46, 2); q.lineTo(44, 18); q.lineTo(34, 24); q.lineTo(14, 24); q.lineTo(4, 18); q.closePath(); }, gr, 2.6);
    g.fillStyle = '#8ad84a'; g.fillRect(3, 0, 42, 4);
    g.strokeStyle = '#4a2a1a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(16, 3); g.lineTo(20, 12); g.lineTo(16, 22); g.moveTo(30, 3); g.lineTo(28, 14); g.stroke();
  }, S); c.ox = 0; c.oy = 0; addTex(scene, 'crumble', c);

  // ---------- floating stone platform (3 tiles = 144 x 40, anchor top-left) ----------
  c = bake(144, 52, (g) => {
    glowDisc(g, 72, 44, 40, '#5ac8ff', 0.5);
    const gr = g.createLinearGradient(0, 0, 0, 40); gr.addColorStop(0, '#c9d6dc'); gr.addColorStop(1, '#5f6c78');
    ol(g, (q) => { q.moveTo(4, 4); q.lineTo(140, 4); q.lineTo(132, 26); q.quadraticCurveTo(72, 46, 12, 26); q.closePath(); }, gr, 3);
    g.fillStyle = '#8ad84a'; g.beginPath(); g.moveTo(4, 5); g.lineTo(140, 5); g.lineTo(138, 10); g.lineTo(6, 10); g.closePath(); g.fill();
    g.fillStyle = '#c8f56f'; g.fillRect(8, 2, 128, 3);
    g.fillStyle = '#7fe0ff'; for (const x of [40, 72, 104]) { g.beginPath(); g.arc(x, 24, 3, 0, TAU); g.fill(); }
  }, S); c.ox = 0; c.oy = 2; addTex(scene, 'mover', c);

  // ---------- waterfall strip (for tiling) ----------
  c = bake(64, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(160,230,255,0.0)'); gr.addColorStop(0.15, 'rgba(190,240,255,0.85)'); gr.addColorStop(0.5, 'rgba(235,252,255,0.95)'); gr.addColorStop(0.85, 'rgba(170,230,255,0.85)'); gr.addColorStop(1, 'rgba(160,230,255,0.0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    const R = new RNG(3);
    for (let i = 0; i < 18; i++) { g.fillStyle = rgba('#ffffff', R.range(0.3, 0.8)); g.fillRect(R.range(8, 56), R.range(0, 128), R.range(1.5, 3.5), R.range(14, 40)); }
    for (let i = 0; i < 10; i++) { g.fillStyle = rgba('#5ab8e8', R.range(0.2, 0.45)); g.fillRect(R.range(8, 56), R.range(0, 128), R.range(1.5, 3), R.range(10, 30)); }
  }, 1); addTex(scene, 'waterfall', c);

  // crossbow bolt and the blade's sweep
  c = bake(36, 12, (g) => {
    const gl = g.createLinearGradient(0, 0, 36, 0); gl.addColorStop(0, 'rgba(120,240,255,0)'); gl.addColorStop(1, 'rgba(180,250,255,0.9)');
    g.fillStyle = gl; g.fillRect(0, 3, 26, 6);
    g.fillStyle = '#6a4424'; g.fillRect(10, 5, 18, 2.4);
    g.fillStyle = '#eef6ff'; g.beginPath(); g.moveTo(36, 6.2); g.lineTo(27, 2.2); g.lineTo(27, 10.2); g.closePath(); g.fill();
  }, S); c.ox = 18; c.oy = 6; addTex(scene, 'bolt', c);
  // a Bone Mage's bolt: a ball of pale fire
  c = bake(44, 44, (g) => {
    const gr = g.createRadialGradient(22, 22, 1, 22, 22, 21);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.26, '#ffe0fa'); gr.addColorStop(0.52, 'rgba(255,96,222,0.92)'); gr.addColorStop(1, 'rgba(140,60,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(22, 22, 21, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath(); g.arc(22, 22, 9.5, 0.5, 2.5); g.stroke(); g.beginPath(); g.arc(22, 22, 9.5, 3.6, 5.6); g.stroke();
  }, S); c.ox = 22; c.oy = 22; addTex(scene, 'orb', c);
  c = bake(120, 130, (g) => {
    g.translate(18, 65);
    for (let k = 0; k < 3; k++) {
      const r0 = 46 + k * 6, r1 = 92 - k * 10, a0 = -1.15 + k * 0.12, a1 = 1.15 - k * 0.12;
      const gr = g.createRadialGradient(0, 0, r0, 0, 0, r1); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, ['rgba(120,240,255,0.55)', 'rgba(255,250,200,0.6)', 'rgba(255,255,255,0.85)'][k]); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r1, a0, a1); g.arc(0, 0, r0, a1, a0, true); g.closePath(); g.fill();
    }
  }, 1.5); c.ox = 18; c.oy = 65; addTex(scene, 'slash', c);
  // weapon pickups (drawn versions; 3D ones replace them)
  c = bake(56, 56, (g) => {
    g.translate(28, 28); g.rotate(-0.7);
    ol(g, (q) => { q.moveTo(-3.5, 6); q.lineTo(-3.5, -20); q.lineTo(0, -26); q.lineTo(3.5, -20); q.lineTo(3.5, 6); q.closePath(); }, '#dfe9f5', 2.4);
    ol(g, (q) => q.rect(-9, 6, 18, 4), '#f0c040', 2.2); ol(g, (q) => q.rect(-2.5, 10, 5, 11), '#8a5a2b', 2.2); ol(g, (q) => q.arc(0, 23, 3.2, 0, TAU), '#f0c040', 2);
  }, S); c.ox = 28; c.oy = 28; addTex(scene, 'wpn_blade', c);
  c = bake(56, 56, (g) => {
    g.translate(28, 28); g.rotate(-0.35);
    ol(g, (q) => q.rect(-16, -2.5, 32, 5), '#8a5a2b', 2.4);
    g.strokeStyle = OUT; g.lineWidth = 6; g.beginPath(); g.arc(4, 0, 15, -1.25, 1.25); g.stroke();
    g.strokeStyle = '#c9a15a'; g.lineWidth = 3; g.beginPath(); g.arc(4, 0, 15, -1.25, 1.25); g.stroke();
    g.strokeStyle = '#f4f4f4'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(8.7, -14.2); g.lineTo(-6, 0); g.lineTo(8.7, 14.2); g.stroke();
  }, S); c.ox = 28; c.oy = 28; addTex(scene, 'wpn_bow', c);

  // sea creatures and skeletons only exist as 3D models; without 3D they borrow the drawn monsters
  for (const [key, from] of [['urchin', 'gobbler'], ['jelly', 'whirlie'], ['skeleton', 'gobbler']]) {
    const src = scene.textures.get(from).getSourceImage();
    addTex(scene, key, src);
    const m = { gobbler: [84, 84, 4], whirlie: [76, 76, 3] }[from], tex = scene.textures.get(key);
    for (let i = 0; i < (key === 'skeleton' ? 4 : 3); i++) tex.add(i, 0, Math.round(i * m[0] * src.s), 0, Math.round(m[0] * src.s), Math.round(m[1] * src.s));
  }

  // 3D-rendered versions replace the drawn monsters, pickups and objects (same keys and sizes).
  // They are rendered shortly after the title appears; a level start flushes the rest.
  make3DSprites(scene, !/[?&](level|scene)=/.test(location.search));
}
