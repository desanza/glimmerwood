// Boot: wait for fonts, paint every texture, then go to the title screen.
import { makeSprites } from '../art/sprites.js';
import { bake, addTex, view } from '../engine/view.js';
import { drawHero } from '../art/hero.js';
import { hero3d } from '../art3d/hero3d.js';
import { loadProps } from '../art3d/terrain3d.js';
import { loadScenery } from '../art/photos.js';
import { loadMonsters, sheetsReady, onSheetProgress } from '../art3d/things3d.js';

// loading bar on the HTML splash (0..1)
function progress(k, label) {
  const bar = document.querySelector('#loading .bar i'), note = document.querySelector('#loading .note');
  if (bar) { bar.style.animation = 'none'; bar.style.transform = `scaleX(${Math.max(0.16, Math.min(1, 0.16 + 0.84 * k)).toFixed(3)})`; }
  if (note && label) note.textContent = label;
}
const paint = () => new Promise((r) => setTimeout(r, 0));     // let the splash repaint between heavy steps
import { idlePose } from '../game/herotex.js';
import { ensureUiArt, Vista } from '../art/menuart.js';
import { applySettings } from './ui.js';
import { TAU } from '../engine/util.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  async create() {
    // Moya's 3D shaders compile in the background while fonts load and the menu art is painted
    const tm = /[?&]timing/.test(location.search), tA = performance.now();
    const heroReady = hero3d.prewarm();
    const picture = (key, url) => new Promise((res) => { const im = new Image(); im.onload = () => { try { this.textures.addImage(key, im); } catch (e) { /* keep the fallback */ } res(true); }; im.onerror = () => res(false); im.src = url; });
    const menuArt = Promise.all([picture('menu_bg', 'assets/img/menu.webp'), picture('menu_bg_soft', 'assets/img/menu_soft.webp')]);
    const extras = Promise.all([loadProps(), loadMonsters(this.game), loadScenery()]);   // needed before a level starts, not before the title
    const direct = /[?&](level|scene)=/.test(location.search);          // debug links jump straight into a level
    if (tm) console.log(`@@boot start (page ${Math.round(tA)}), 3D setup took ${Math.round(performance.now() - tA)} ms`);
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('64px "Lilita One"'),
          document.fonts.load('32px "Bree Serif"'),
          document.fonts.load('600 24px "Nunito"'),
          document.fonts.load('700 24px "Nunito"'),
          document.fonts.load('800 24px "Nunito"'),
          document.fonts.load('italic 700 24px "Nunito"'),
          document.fonts.load('600 24px "Fredoka"'),
          document.fonts.load('700 24px "Fredoka"'),
        ]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch (e) { /* fall back to system fonts */ }
    const T0 = performance.now(), lap = (n) => { if (/[?&]timing/.test(location.search)) console.log(`@@boot ${n} ${Math.round(performance.now() - T0)} ms (page ${Math.round(performance.now())})`); };
    lap('fonts ready');
    progress(0.08, 'Gathering seeds…'); await paint();
    makeSprites(this); lap('sprites');
    onSheetProgress((k) => progress(0.5 + 0.45 * k));
    progress(0.2, 'Carving the menu…'); await paint();
    ensureUiArt(this); lap('menu ui art');
    applySettings();
    const q0 = new URLSearchParams(location.search);
    progress(0.34, 'Painting the sky…'); await paint();
    await Promise.race([menuArt, new Promise((r) => setTimeout(r, 5000))]);
    // the painted vista is only needed when the title picture could not be loaded
    if (!q0.get('level') && !this.textures.exists('menu_bg')) { Vista.prepare(this); lap('menu vista'); }
    progress(0.5, 'Waking the guardians…'); await paint();
    // the hero, the scenery props and the skeleton sheets are all ready before the title shows
    await Promise.race([Promise.all([heroReady, sheetsReady(), direct ? extras : null]), new Promise((r) => setTimeout(r, 12000))]); lap('hero and sheets');
    progress(1, 'Entering the Wild Between…');
    makeUiTextures(this); lap('hud textures');
    const el = document.getElementById('loading');
    if (el) { el.classList.add('hide'); setTimeout(() => el.remove(), 600); }
    const q = new URLSearchParams(location.search);
    if (q.get('level')) this.scene.start('Play', { level: q.get('level') });
    else if (q.get('scene') === 'Results') this.scene.start('Results', { level: 'sky', acorns: 140, total: 162, jars: 2, jarsTotal: 3, time: 83.4 });
    else if (q.get('scene')) this.scene.start(q.get('scene'), { open: q.get('open') || undefined });
    else this.scene.start('Title');
  }
}

function makeUiTextures(scene) {
  const S = Math.max(2, view.artScale);
  // round portrait of Moya for the HUD: bronze ring, dusk sky
  let c = bake(112, 112, (g) => {
    g.fillStyle = '#24140a'; g.beginPath(); g.arc(56, 58, 54, 0, TAU); g.fill();
    const ring = g.createLinearGradient(0, 4, 0, 108); ring.addColorStop(0, '#ffe6a0'); ring.addColorStop(0.5, '#d9963a'); ring.addColorStop(1, '#8a5220');
    g.fillStyle = ring; g.beginPath(); g.arc(56, 56, 50, 0, TAU); g.fill();
    g.fillStyle = '#24140a'; g.beginPath(); g.arc(56, 56, 44.5, 0, TAU); g.fill();
    const sky = g.createLinearGradient(0, 12, 0, 100); sky.addColorStop(0, '#5a3f93'); sky.addColorStop(0.55, '#ec8580'); sky.addColorStop(1, '#ffd08a');
    g.fillStyle = sky; g.beginPath(); g.arc(56, 56, 42.5, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(56, 56, 42.5, 0, TAU); g.clip();
    g.translate(56, 62); g.scale(1.5, 1.5); g.translate(-2, 56);
    drawHero(g, idlePose(0.3, { expr: 'happy', portrait: true }));
    g.restore();
    g.strokeStyle = 'rgba(255,244,210,0.75)'; g.lineWidth = 2.5; g.beginPath(); g.arc(56, 56, 47.5, -2.6, -1.5); g.stroke();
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
      g.fillStyle = '#24140a'; g.beginPath(); g.arc(0, 1.5, 24, 0, TAU); g.fill();
      const gr = g.createLinearGradient(0, -22, 0, 22); gr.addColorStop(0, col); gr.addColorStop(1, dark);
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(0, -10, 14, 7, 0, 0, TAU); g.fill();
      draw(g);
    }, S);
    cc.ox = 36; cc.oy = 36; addTex(scene, key, cc);
  };
  badge('cue_jump', '#5fe0ff', '#2a8fe0', (g) => {
    g.fillStyle = '#ffffff'; g.strokeStyle = '#24140a'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -14); g.lineTo(13, 1); g.lineTo(5, 1); g.lineTo(5, 13); g.lineTo(-5, 13); g.lineTo(-5, 1); g.lineTo(-13, 1); g.closePath(); g.stroke(); g.fill();
  });
  badge('cue_punch', '#ff7ab8', '#e0407a', (g) => {
    g.fillStyle = '#fff6b0'; g.strokeStyle = '#24140a'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 7 : 16; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.stroke(); g.fill();
  });
  badge('cue_glide', '#9cff7a', '#3fae4a', (g) => {
    g.font = '800 13px "Nunito", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3; g.strokeStyle = '#24140a'; g.strokeText('HOLD', 0, 1); g.fillStyle = '#ffffff'; g.fillText('HOLD', 0, 1);
  });

  // a distant bird (two wing strokes)
  c = bake(40, 20, (g) => {
    g.strokeStyle = '#3a4f7a'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4, 6); g.quadraticCurveTo(12, 2, 20, 12); g.quadraticCurveTo(28, 2, 36, 6); g.stroke();
  }, S);
  c.ox = 20; c.oy = 10; addTex(scene, 'bird', c);
}
