// Boot: wait for fonts, paint every texture, then go to the title screen.
import { makeSprites } from '../art/sprites.js';
import { bake, addTex, view } from '../engine/view.js';
import { drawHero } from '../art/hero.js';
import { idlePose } from '../game/herotex.js';
import { TAU } from '../engine/util.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  async create() {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('64px "Lilita One"'),
          document.fonts.load('600 24px "Fredoka"'),
          document.fonts.load('700 24px "Fredoka"'),
        ]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch (e) { /* fall back to system fonts */ }
    makeSprites(this);
    makeUiTextures(this);
    const el = document.getElementById('loading');
    if (el) { el.classList.add('hide'); setTimeout(() => el.remove(), 600); }
    const q = new URLSearchParams(location.search);
    if (q.get('level')) this.scene.start('Play', { level: q.get('level') });
    else if (q.get('scene')) this.scene.start(q.get('scene'));
    else this.scene.start('Title');
  }
}

function makeUiTextures(scene) {
  const S = Math.max(2, view.artScale);
  // round portrait of Zip for the HUD
  let c = bake(112, 112, (g) => {
    g.fillStyle = '#2a1630'; g.beginPath(); g.arc(56, 58, 54, 0, TAU); g.fill();
    const ring = g.createLinearGradient(0, 0, 0, 112); ring.addColorStop(0, '#ffe98a'); ring.addColorStop(1, '#f0a020');
    g.fillStyle = ring; g.beginPath(); g.arc(56, 56, 50, 0, TAU); g.fill();
    const sky = g.createLinearGradient(0, 10, 0, 100); sky.addColorStop(0, '#7cc8ff'); sky.addColorStop(1, '#c9ecff');
    g.fillStyle = sky; g.beginPath(); g.arc(56, 56, 43, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(56, 56, 43, 0, TAU); g.clip();
    g.translate(56, 64); g.scale(1.6, 1.6); g.translate(-3, 51);
    drawHero(g, idlePose(0.3, { expr: 'happy' }));
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.arc(56, 56, 46, -2.6, -1.4); g.stroke();
  }, S);
  c.ox = 56; c.oy = 56; addTex(scene, 'portrait', c);

  // small jar icon from the big jar art
  const jar = scene.textures.get('jar').getSourceImage();
  c = bake(30, 40, (g) => { g.drawImage(jar, 0, 0, 30, 40); }, S);
  c.ox = 15; c.oy = 20; addTex(scene, 'icon_jar', c);

  // music-level cue markers: jump arrow, punch star, hold-to-glide
  const badge = (key, col, dark, draw) => {
    const cc = bake(72, 72, (g) => {
      g.translate(36, 36);
      const gl = g.createRadialGradient(0, 0, 8, 0, 0, 36); gl.addColorStop(0, col + 'aa'); gl.addColorStop(1, col + '00');
      g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 36, 0, TAU); g.fill();
      g.fillStyle = '#2a1630'; g.beginPath(); g.arc(0, 1.5, 24, 0, TAU); g.fill();
      const gr = g.createLinearGradient(0, -22, 0, 22); gr.addColorStop(0, col); gr.addColorStop(1, dark);
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(0, -10, 14, 7, 0, 0, TAU); g.fill();
      draw(g);
    }, S);
    cc.ox = 36; cc.oy = 36; addTex(scene, key, cc);
  };
  badge('cue_jump', '#5fe0ff', '#2a8fe0', (g) => {
    g.fillStyle = '#ffffff'; g.strokeStyle = '#2a1630'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -14); g.lineTo(13, 1); g.lineTo(5, 1); g.lineTo(5, 13); g.lineTo(-5, 13); g.lineTo(-5, 1); g.lineTo(-13, 1); g.closePath(); g.stroke(); g.fill();
  });
  badge('cue_punch', '#ff7ab8', '#e0407a', (g) => {
    g.fillStyle = '#fff6b0'; g.strokeStyle = '#2a1630'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 7 : 16; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.stroke(); g.fill();
  });
  badge('cue_glide', '#9cff7a', '#3fae4a', (g) => {
    g.font = '700 13px "Fredoka", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3; g.strokeStyle = '#2a1630'; g.strokeText('HOLD', 0, 1); g.fillStyle = '#ffffff'; g.fillText('HOLD', 0, 1);
  });

  // game logo
  c = bake(980, 300, (g) => {
    const word = 'Glimmerwood';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '150px "Lilita One", "Arial Black", sans-serif';
    g.save(); g.translate(490, 190); g.rotate(-0.03);
    // shadow + thick outline
    g.lineJoin = 'round';
    g.fillStyle = 'rgba(40,10,60,0.35)'; g.fillText(word, 6, 16);
    g.strokeStyle = '#2a1630'; g.lineWidth = 30; g.strokeText(word, 0, 0);
    g.strokeStyle = '#7a3aa0'; g.lineWidth = 16; g.strokeText(word, 0, 0);
    const fill = g.createLinearGradient(0, -110, 0, 10);
    fill.addColorStop(0, '#fffbd0'); fill.addColorStop(0.45, '#ffd84a'); fill.addColorStop(1, '#ff8a2a');
    g.fillStyle = fill; g.fillText(word, 0, 0);
    // glossy top
    g.save(); g.beginPath(); g.rect(-480, -120, 960, 62); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText(word, 0, 0); g.restore();
    g.restore();
    // ribbon subtitle
    g.save(); g.translate(490, 252);
    g.fillStyle = '#2a1630'; roundRect(g, -250, -30, 500, 62, 31); g.fill();
    const rib = g.createLinearGradient(0, -26, 0, 26); rib.addColorStop(0, '#7fe0ff'); rib.addColorStop(1, '#3a8ff0');
    g.fillStyle = rib; roundRect(g, -244, -25, 488, 52, 26); g.fill();
    g.font = '700 32px "Fredoka", sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText("Zip's Sky Adventure", 0, 2);
    g.restore();
    // sparkles
    for (const [x, y, r] of [[120, 70, 14], [880, 60, 18], [930, 160, 10], [70, 190, 9]]) star(g, x, y, r);
  }, S);
  c.ox = 490; c.oy = 150; addTex(scene, 'logo', c);

  // floating island for menus
  c = bake(520, 300, (g) => {
    g.fillStyle = '#6f6a7c';
    g.beginPath(); g.moveTo(20, 90);
    g.quadraticCurveTo(120, 300, 260, 290); g.quadraticCurveTo(420, 290, 500, 90); g.closePath(); g.fill();
    g.fillStyle = '#8f8a9c';
    g.beginPath(); g.moveTo(40, 90); g.quadraticCurveTo(140, 250, 250, 250); g.quadraticCurveTo(360, 250, 470, 90); g.closePath(); g.fill();
    g.fillStyle = '#c2b8a6'; roundRect(g, 14, 64, 492, 46, 14); g.fill();
    g.strokeStyle = '#3b3546'; g.lineWidth = 3;
    for (let x = 60; x < 500; x += 70) { g.beginPath(); g.moveTo(x, 66); g.lineTo(x, 108); g.stroke(); }
    g.fillStyle = '#97d93f';
    for (let x = 18; x < 504; x += 26) { g.beginPath(); g.ellipse(x, 66, 18, 11, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#efff8f';
    for (let x = 26; x < 500; x += 26) { g.beginPath(); g.ellipse(x, 60, 9, 4, 0, 0, TAU); g.fill(); }
    // hanging vines
    g.strokeStyle = '#3f8a2e'; g.lineWidth = 4;
    for (const [x, l] of [[60, 70], [150, 110], [330, 90], [430, 60]]) { g.beginPath(); g.moveTo(x, 100); g.quadraticCurveTo(x + 8, 100 + l / 2, x - 4, 100 + l); g.stroke(); }
    // little waterfall
    const wf = g.createLinearGradient(0, 100, 0, 300); wf.addColorStop(0, 'rgba(235,250,255,0.95)'); wf.addColorStop(1, 'rgba(235,250,255,0)');
    g.fillStyle = wf; g.fillRect(380, 96, 18, 204);
  }, Math.max(1, view.artScale));
  c.ox = 260; c.oy = 64; addTex(scene, 'island', c);
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function star(g, x, y, r) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#fff6c0'; g.strokeStyle = '#2a1630'; g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.38 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.stroke(); g.fill(); g.restore();
}
