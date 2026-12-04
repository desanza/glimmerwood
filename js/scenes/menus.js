// Title screen (main menu, world select, settings, leaderboard, quit) and the results screen.
import { view, bimg, setCamTopLeft, VIEW_W, VIEW_H } from '../engine/view.js';
import { sound } from '../game/sound.js';
import { HeroSprite, idlePose } from '../game/herotex.js';
import { LEVELS, LEVEL_ORDER } from '../game/levels.js';
import { Vista, LOGO, ensureUiArt, panelTex, plankTex } from '../art/menuart.js';
import {
  txt, body, head, woodButton, panel, sliderRow, choiceRow, actionRow, Menu, fmtTime, loadSave, storeResult, loadingThen,
  getSettings, saveSettings, applySettings, GOLD, CREAM,
} from './ui.js';
import { askName } from './namebox.js';
import { ensureWorldArt } from './worldart.js';
import { getPlayer, playerName, setPlayerName, recordRun, submitRun, fetchBoards, syncRuns, localBoards, isOnline, SCORE_RULE } from '../game/board.js';

const WORLDS = [
  { id: 'sky', art: 'm_world_sky', blurb: 'Bounce, glide and wall-jump across the floating ruins.' },
  { id: 'groove', art: 'm_world_groove', blurb: 'Climb through the lantern-lit canopy at night.' },
  { id: 'chase', art: 'm_world_chase', blurb: 'The Gobbler King wakes. Run, and don’t look back.' },
  { id: 'coast', art: 'm_world_coast', name: 'The Sunken Coast', blurb: 'Swim through drowned temples under a turquoise tide.' },
  { id: 'crypt', art: 'm_world_crypt', name: 'The Bone Vaults', blurb: 'Take up blade and crossbow against the skeleton guard.' },
];
const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];
const italic = { extra: { fontStyle: 'italic 700' } };
const fmtNum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ---- the player's name (for the shared leaderboard): asked once when it first matters
let askedName = false, askedAtResults = false;
async function ensureName(opts) {
  if (playerName() || askedName) return playerName();
  askedName = true;
  const n = await askName(opts);
  if (n) setPlayerName(n);
  return playerName();
}
async function changeName() {
  const n = await askName({ title: playerName() ? 'Change your name' : 'What’s your name?', skipLabel: 'Cancel' });
  if (n) setPlayerName(n);
  return playerName();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}
function setupCamera(scene) {
  const cam = scene.cameras.main;
  cam.setZoom(view.zoom);
  setCamTopLeft(cam, 0, 0);
  return cam;
}

// The title screen can be the player's own painted picture (assets/img/menu.webp, 1672x941) with the
// buttons that are painted into it made live. ART_BUTTONS are the button boxes in picture pixels.
const ART = { k: VIEW_W / 1672 };
const ART_BUTTONS = [[808, 424, 1154, 512], [830, 520, 1136, 590], [828, 596, 1130, 664], [828, 668, 1126, 736], [824, 740, 1122, 806]];
function artButton(scene, rect, onPick, i) {
  const k = ART.k, [x0, y0, x1, y1] = rect, w = (x1 - x0) * k, h = (y1 - y0) * k;
  const c = scene.add.container(((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k);
  const glow = bimg(scene, 0, 3, 'm_glow').setBlendMode('ADD').setAlpha(0).setTint(i === 0 ? 0xffe9a8 : 0xffd27a);
  glow.setScale(glow.baseScale * (w / 135), glow.baseScale * (h / 34));
  // the same pixels again, added on top with soft edges: the plank lights up without moving
  const key = `menu_lit_${i}`;
  if (!scene.textures.exists(key)) {
    const src = scene.textures.get('menu_bg').getSourceImage(), cw = x1 - x0, ch = y1 - y0;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    g.drawImage(src, x0, y0, cw, ch, 0, 0, cw, ch);
    g.globalCompositeOperation = 'destination-in';
    const ix = i === 0 ? 34 : 22, iy = 12;
    if ('filter' in g) g.filter = 'blur(7px)';
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(ix, iy, cw - ix * 2, ch - iy * 2, 18) : g.rect(ix, iy, cw - ix * 2, ch - iy * 2); g.fill();
    scene.textures.addCanvas(key, cv);
  }
  const lit = scene.add.image(0, 0, key).setScale(k).setBlendMode('ADD').setAlpha(0);
  c.add([glow, lit]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
  c.on('pointerdown', () => { if (c.menu && !c.menu.enabled) return; if (c.menu) c.menu.focus(c.idx, true); sound.sfx('ui_select'); c.pick(); });
  c.setHot = (hot) => {
    if (c.hot === hot) return;
    c.hot = hot;
    scene.tweens.killTweensOf([lit, glow]);
    scene.tweens.add({ targets: lit, alpha: hot ? 0.6 : 0, duration: 140 });
    scene.tweens.add({ targets: glow, alpha: hot ? 1 : 0, duration: 180 });
  };
  c.pick = onPick; c.hot = false; c.glow = glow;
  return c;
}

// ------------------------------------------------------------------------------------- Title
export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  init(data) { this.openAt = (data && data.open) || null; this.focusAt = (data && data.focus) || 0; }

  create() {
    this.t = 0; this.leaving = false; this.modes = {}; this.mode = null;
    // scene objects are reused between visits: forget everything the last visit built
    this.logo = null; this.playGlow = null; this.sparks = null; this.fsRow = null; this.chimeT = 5;
    const cam = setupCamera(this);
    ensureUiArt(this);
    applySettings();
    this.low = getSettings().quality === 'low';
    this.art = this.textures.exists('menu_bg') && !/[?&]oldmenu/.test(location.search);
    this.artGlows = null; this.softBg = null;
    if (this.art) {
      // the painted title picture, sharp and still; light, sparks and leaves move over it
      this.add.image(VIEW_W / 2, VIEW_H / 2, 'menu_bg').setDisplaySize(VIEW_W, VIEW_H).setDepth(-60);
      if (this.textures.exists('menu_bg_soft')) this.softBg = this.add.image(VIEW_W / 2, VIEW_H / 2, 'menu_bg_soft').setDisplaySize(VIEW_W + 2, VIEW_H + 2).setDepth(54).setAlpha(0);
      this.vista = { update() {}, offset: () => ({ x: 0, y: 0 }), setRays() {} };
      this.hero = null;
    } else {
      this.vista = new Vista(this, { low: this.low });
      this.hero = new HeroSprite(this, 'heroTitle', 21, 2.3);
    }
    this.dim = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + 200, VIEW_H + 100, 0x140a22, 1).setDepth(55).setAlpha(0);
    this.buildDeco();
    this.show(['worlds', 'settings', 'leaderboard'].includes(this.openAt) ? this.openAt : 'main', true);
    if (sound.currentMusic() !== 'title') sound.playMusic('title');
    if (!this.focusAt) cam.fadeIn(500, 20, 10, 34);
    this.onFs = () => { if (this.fsRow) this.fsRow.refresh(); };
    document.addEventListener('fullscreenchange', this.onFs);
    this.events.once('shutdown', () => document.removeEventListener('fullscreenchange', this.onFs));
    this.time.delayedCall(900, applySettings);   // the audio engine may only just have loaded
  }

  // tagline, blurb, version: stay up behind the dialogs
  buildDeco() {
    const d = this.add.container(0, 0).setDepth(58);
    if (this.art) {            // the picture already carries the tagline, the blurb and the version
      d.add(body(this, VIEW_W - 16, VIEW_H - 13, 'Made with Claude', 13, '#fff3c8', { ox: 1, weight: '600' }).setAlpha(0.8));
      this.deco = d; this.seedIcon = null;
      return;
    }
    const tag = body(this, 196, 80, 'Small Guardian…\nBig Adventure…', 26, '#fff3c8', italic).setRotation(-0.09);
    const sw = this.add.graphics();
    sw.lineStyle(3, 0xffb84a, 0.9); sw.beginPath(); sw.moveTo(128, 132); sw.lineTo(250, 116); sw.strokePath();
    const strip = this.add.graphics();
    strip.fillStyle(0x1a0c1e, 0.6); strip.fillRoundedRect(30, 628, 452, 70, 24);
    strip.lineStyle(1.5, 0xffd98a, 0.35); strip.strokeRoundedRect(30, 628, 452, 70, 24);
    strip.fillStyle(0xffc45a, 0.18); strip.fillCircle(72, 663, 26); strip.lineStyle(2, 0xffd98a, 0.8); strip.strokeCircle(72, 663, 24);
    const seed = bimg(this, 72, 663, 'm_ico_seed'); seed.setScale(seed.baseScale * 0.82);
    const blurb = body(this, 110, 663, 'Restore the lost seeds\nand bring colour back to the world.', 19, '#fff0d2', { ox: 0, align: 'left', ...italic });
    const ver = body(this, VIEW_W - 22, 24, 'v1.0.0', 17, '#fff3c8', { ox: 1, ...italic });
    const credit = body(this, VIEW_W - 20, VIEW_H - 15, 'Made with Claude · 3D models by Kay Lousberg (CC0)', 14, '#ffffff', { ox: 1, weight: '600' }).setAlpha(0.85);
    d.add([tag, sw, strip, seed, blurb, ver, credit]);
    this.deco = d; this.seedIcon = seed;
  }

  build(mode) {
    if (mode === 'main') return this.buildMain();
    if (mode === 'worlds') return this.buildWorlds();
    if (mode === 'settings') return this.buildSettings();
    if (mode === 'leaderboard') return this.buildLeaderboard();
    if (mode === 'quit') return this.buildQuit();
    return this.buildBye();
  }

  show(mode, instant) {
    if (this.leaving) return;
    if (!this.modes[mode]) this.modes[mode] = this.build(mode);
    const prev = this.modes[this.mode], cur = this.modes[mode];
    if (prev && prev !== cur) {
      if (prev.menu) prev.menu.deactivate();
      this.tweens.killTweensOf(prev.root);
      this.tweens.add({ targets: prev.root, alpha: 0, y: 12, duration: instant ? 1 : 150, onComplete: () => prev.root.setVisible(false) });
    }
    this.mode = mode;
    this.tweens.killTweensOf(cur.root);
    cur.root.setVisible(true).setAlpha(0).setY(-12);
    this.tweens.add({ targets: cur.root, alpha: 1, y: 0, duration: instant ? 1 : 220, delay: instant ? 0 : 90, ease: 'Cubic.easeOut' });
    if (cur.onShow) cur.onShow();
    if (cur.menu) cur.menu.activate();
    this.tweens.add({ targets: this.dim, alpha: (cur.dim || 0) * (this.softBg ? 0.35 : 1), duration: 220 });
    if (this.softBg) this.tweens.add({ targets: this.softBg, alpha: mode === 'main' ? 0 : 1, duration: 220 });
    this.deco.setVisible(!cur.hideDeco);
    if (this.sparks) this.sparks.setVisible(mode === 'main');
    this.vista.setRays(!cur.hideDeco);
  }

  // ---- main menu on the painted picture: its five buttons become live
  buildArtMain() {
    const root = this.add.container(0, 0).setDepth(60), k = ART.k;
    // living light: the swirl in the O, the far portal, the sun and the guardian's crystal breathe
    this.artGlows = [[962, 233, 0x4ff5ea, 0.95, 1.0], [1562, 300, 0x6fd8ff, 0.8, 1.35], [607, 414, 0xffe2a0, 1.5, 0.6], [456, 514, 0xffb84a, 0.45, 1.8]].map(([x, y, tint, sc, sp], i) => {
      const g = bimg(this, x * k, y * k, 'm_glow').setBlendMode('ADD').setTint(tint).setAlpha(0.15);
      g.setScale(g.baseScale * sc, g.baseScale * sc * 2); g.sp = sp; g.ph = i * 1.7;
      root.add(g); return g;
    });
    if (this.textures.exists('spark') && !this.low) {
      this.sparks = this.add.particles(962 * k, 232 * k, 'spark', {
        x: { min: -250, max: 250 }, y: { min: -120, max: 110 }, lifespan: 1600, speedY: { min: -22, max: -6 }, speedX: { min: -8, max: 8 },
        scale: { start: 0.4, end: 0 }, alpha: { start: 0.9, end: 0 }, rotate: { min: 0, max: 360 }, frequency: 210, blendMode: 'ADD',
        tint: [0xfff0b0, 0x9ff6ff, 0xffffff],
      }).setDepth(61);
      // fireflies and falling leaves give the still picture some air
      const flies = this.add.particles(0, 0, 'spark', {
        x: { min: 0, max: VIEW_W }, y: { min: 240, max: VIEW_H }, lifespan: 5200, speedY: { min: -16, max: 8 }, speedX: { min: -14, max: 14 },
        scale: { start: 0.26, end: 0.05 }, alpha: { start: 0, end: 0.85, ease: 'Sine.easeInOut' }, frequency: 320, blendMode: 'ADD', tint: [0x9ff6ff, 0xfff0b0],
      }).setDepth(41);
      root.add(flies);
      if (this.textures.exists('leafGreen')) {
        const ls = 1 / (this.textures.get('leafGreen').getSourceImage().s || 1);
        const leaves = this.add.particles(0, 0, 'leafGreen', {
          x: { min: -40, max: 560 }, y: -24, lifespan: 9000, speedX: { min: 24, max: 80 }, speedY: { min: 34, max: 76 }, rotate: { start: 0, end: 420 },
          scale: { start: ls * 0.9, end: ls * 0.7 }, alpha: { start: 0.95, end: 0.6 }, frequency: 950,
        }).setDepth(42);
        root.add(leaves);
      }
    }
    const acts = [() => this.startLevel(LEVEL_ORDER[0]), () => this.show('worlds'), () => this.show('settings'), () => this.show('leaderboard'), () => this.show('quit')];
    const btns = ART_BUTTONS.map((r, i) => artButton(this, r, acts[i], i));
    root.add(btns);
    this.playGlow = btns[0].glow;
    return { root, menu: new Menu(btns) };
  }

  // ---- main menu: logo + five buttons
  buildMain() {
    if (this.art) return this.buildArtMain();
    const root = this.add.container(0, 0).setDepth(60);
    const lx = 762, ly = 178, ls = 0.8;
    const glow = bimg(this, lx, ly - 6, 'm_glow').setBlendMode('ADD').setAlpha(0.3);
    glow.setScale(glow.baseScale * 3.3, glow.baseScale * 3.4);
    const logo = bimg(this, lx, ly, 'm_logo'); logo.setScale(logo.baseScale * ls);
    const swirl = bimg(this, 0, 0, 'm_swirl').setBlendMode('ADD');
    this.logo = { logo, swirl, glow, lx, ly, ls, sx: lx + (LOGO.o.x - LOGO.ax) * ls, sy: ly + (LOGO.o.y - LOGO.ay) * ls, ss: swirl.baseScale * ls * 0.86 };
    if (this.textures.exists('spark') && !this.low) {
      this.sparks = this.add.particles(lx, ly, 'spark', {
        x: { min: -260, max: 260 }, y: { min: -140, max: 120 }, lifespan: 1500, speedY: { min: -24, max: -6 }, speedX: { min: -8, max: 8 },
        scale: { start: 0.42, end: 0 }, alpha: { start: 0.95, end: 0 }, rotate: { min: 0, max: 360 }, frequency: 190, blendMode: 'ADD',
        tint: [0xfff0b0, 0x9ff6ff, 0xffffff],
      }).setDepth(61);
    }
    const bx = 762;
    const std = { w: 312, h: 58, size: 26 };
    const btns = [
      woodButton(this, bx, 384, 'PLAY', () => this.startLevel(LEVEL_ORDER[0]), { w: 350, h: 82, kind: 'gold', size: 44, icon: 'm_ico_play' }),
      woodButton(this, bx, 468, 'SELECT WORLD', () => this.show('worlds'), { ...std, icon: 'm_ico_map' }),
      woodButton(this, bx, 531, 'SETTINGS', () => this.show('settings'), { ...std, icon: 'm_ico_gear' }),
      woodButton(this, bx, 594, 'LEADERBOARD', () => this.show('leaderboard'), { ...std, icon: 'm_ico_trophy' }),
      woodButton(this, bx, 657, 'QUIT', () => this.show('quit'), { ...std, icon: 'm_ico_door' }),
    ];
    const logoBox = this.add.container(0, 0, [glow, logo, swirl]);
    const btnBox = this.add.container(0, 0, btns);
    root.add([logoBox, btnBox]);
    if (!this.openAt) {
      logoBox.setAlpha(0).setY(-36); btnBox.setAlpha(0).setY(34);
      this.tweens.add({ targets: logoBox, alpha: 1, y: 0, duration: 700, delay: 250, ease: 'Back.easeOut' });
      this.tweens.add({ targets: btnBox, alpha: 1, y: 0, duration: 520, delay: 520, ease: 'Cubic.easeOut' });
    }
    // a soft breathing glow keeps the eye on PLAY
    this.playGlow = btns[0].list[0];
    return { root, menu: new Menu(btns) };
  }

  // ---- world select: four illustrated cards
  buildWorlds() {
    const root = this.add.container(0, 0).setDepth(60);
    root.add(head(this, VIEW_W / 2, 78, 'Select World', 52, GOLD, { thick: 7 }));
    const save = loadSave(), cards = [];
    ensureWorldArt(this);
    const list = WORLDS.filter((w) => w.locked || LEVELS[w.id]);
    // five worlds share one row: the cards get a little narrower, everything else keeps its place
    const slim = list.length > 4, CW = slim ? 236 : 268, PITCH = slim ? 248 : 296, BX = -CW / 2 + 24;
    list.forEach((w, i) => {
      const x = VIEW_W / 2 + (i - (list.length - 1) / 2) * PITCH, y = 374;
      const c = this.add.container(x, y);
      const glow = bimg(this, 0, 4, 'm_glow').setBlendMode('ADD').setAlpha(0);
      glow.setScale(glow.baseScale * (slim ? 1.7 : 1.9), glow.baseScale * 4.8);
      const bg = bimg(this, 0, 0, panelTex(this, CW, 424));
      const art = bimg(this, 0, slim ? -126 : -118, w.art);
      if (slim) art.setScale(art.baseScale * 0.885);
      const name = w.locked ? w.name : LEVELS[w.id].name;
      const nameT = head(this, 0, slim ? -26 : -8, name, slim ? 21 : 25, w.locked ? '#c9b8a8' : CREAM, { extra: { wordWrap: { width: CW - 30 } } });
      const blurb = body(this, 0, slim ? 44 : 62, w.blurb, slim ? 15.5 : 16, w.locked ? '#a898a0' : '#f3dfc0', { weight: '600', extra: { wordWrap: { width: CW - 40 }, lineSpacing: 3 } });
      const s = save[w.id];
      const done = !w.locked && s && s.done;
      const best = w.locked ? '' : !done ? 'Not played yet'
        : slim ? `${MEDALS[s.medal || 1]} · ${fmtTime(s.time)}\n${s.acorns}/${s.total} seeds`
          : `${MEDALS[s.medal || 1]} · ${s.acorns}/${s.total} seeds · ${fmtTime(s.time)}`;
      const bestT = body(this, 0, slim ? 114 : 122, best, slim ? 13.5 : 14.5, done ? '#b8e87a' : '#c9b29a', { weight: '800', extra: { lineSpacing: 1 } });
      const tag = bimg(this, 0, 166, plankTex(this, 150, 40, w.locked ? 'dark' : 'gold', false));
      const tagT = txt(this, 0, 165, w.locked ? 'COMING SOON' : 'PLAY', w.locked ? 17 : 22, w.locked ? '#c9b8a8' : '#fffbe8', { stroke: w.locked ? '#1a0c06' : '#8a3f0e', thick: 4 });
      const badge = this.add.graphics();
      badge.fillStyle(0x24140a, 1); badge.fillCircle(BX, -186, 23); badge.fillStyle(w.locked ? 0x6a5a66 : 0xffb23a, 1); badge.fillCircle(BX, -187, 19);
      const num = txt(this, BX, -188, String(i + 1), 26, '#fffbe8', { stroke: '#5a2a08', thick: 4 });
      c.add([glow, bg, art, nameT, blurb, bestT, tag, tagT, badge, num]);
      if (w.locked) {
        art.setTint(0x6f6f96);
        const lockBg = this.add.circle(0, -118, 30, 0x140a22, 0.75);
        const lock = bimg(this, 0, -118, 'm_ico_lock');
        c.add([lockBg, lock]);
        c.setAlpha(0.86);
      } else {
        c.setSize(CW, 424).setInteractive({ useHandCursor: true });
        c.hot = false;
        c.setHot = (hot) => {
          if (c.hot === hot) return; c.hot = hot;
          this.tweens.killTweensOf([c, glow]);
          this.tweens.add({ targets: c, scale: hot ? 1.05 : 1, y: hot ? y - 10 : y, duration: 170, ease: 'Back.easeOut' });
          this.tweens.add({ targets: glow, alpha: hot ? 0.75 : 0, duration: 180 });
          nameT.setColor(hot ? '#ffe9a8' : CREAM);
        };
        c.pick = () => this.startLevel(w.id);
        c.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
        c.on('pointerdown', () => { if (c.menu && !c.menu.enabled) return; c.menu.focus(c.idx, true); sound.sfx('ui_select'); c.pick(); });
        cards.push(c);
      }
      root.add(c);
    });
    const back = woodButton(this, 118, 62, 'Back', () => { sound.sfx('ui_back'); this.show('main'); }, { w: 176, h: 52, size: 24, icon: 'm_ico_back' });
    back.on('pointerover', () => back.setHot(true)); back.on('pointerout', () => back.setHot(false));
    root.add(back);
    const hint = view.isTouch ? 'Tap a world to play' : '← →  choose        Enter  play        Esc  back';
    root.add(body(this, VIEW_W / 2, VIEW_H - 34, hint, 19, '#fff3d6', { weight: '700' }));
    return { root, menu: new Menu(cards, { horizontal: true, onBack: () => this.show('main') }), dim: 0.5, hideDeco: true };
  }

  // ---- settings
  buildSettings() {
    const root = this.add.container(0, 0).setDepth(60);
    const P = panel(this, 792, 362, 664, 640, 'Settings'); root.add(P);
    const st = getSettings;
    const music = sliderRow(this, -194, 'Music volume', () => st().music, (v) => saveSettings({ music: v }));
    const sfx = sliderRow(this, -150, 'Sound effects', () => st().sfx, (v) => saveSettings({ sfx: v }));
    // changing quality rebuilds the title right away (fewer rays, sparkles, butterflies and leaves on Low)
    const quality = choiceRow(this, -106, 'Graphics quality', () => (st().quality === 'low' ? 'Low' : 'High'), () => {
      saveSettings({ quality: st().quality === 'low' ? 'high' : 'low' });
      this.time.delayedCall(120, () => this.scene.restart({ open: 'settings', focus: 2 }));
    });
    const fs = choiceRow(this, -62, 'Fullscreen', () => (document.fullscreenElement ? 'On' : 'Off'), () => toggleFullscreen());
    const mute = choiceRow(this, -18, 'Sound', () => (st().muted ? 'Muted' : 'On'), () => saveSettings({ muted: !st().muted }));
    const who = actionRow(this, 26, 'Player name', () => playerName() || 'Not set', (redraw) => changeName().then(() => { if (who.scene) redraw(); }));
    this.fsRow = fs;
    P.add([music, sfx, quality, fs, mute, who]);
    P.add(this.add.rectangle(0, 54, 554, 2, 0xffd98a, 0.25));
    P.add(head(this, -270, 78, 'Controls', 24, GOLD, { ox: 0 }));
    if (view.isTouch) {
      P.add(body(this, -270, 146, 'Use the on-screen buttons:\n◀ ▶  run        ⬆  jump (tap again in the air and hold to glide)\n✊  attack        »  dash        II  pause', 17, CREAM, { ox: 0, align: 'left', weight: '600', extra: { lineSpacing: 8 } }));
    } else {
      const L = [['Run', '← →  or  A D'], ['Jump', 'Space,  ↑  or  W'], ['Glide', 'jump again in the air, hold'], ['Wall-jump', 'jump off a wall'], ['Sprint', 'hold Shift']];
      const R = [['Attack', 'X'], ['Strike up', 'hold ↑ and press X'], ['Ground pound', '↓ + X in the air'], ['Dash', 'V  or  E'], ['Pause', 'Esc  or  P'], ['Fullscreen', 'F']];
      const cell = (x, y, k, v, kw) => { P.add(body(this, x, y, k, 15.5, '#ffd98a', { ox: 0, weight: '800' })); P.add(body(this, x + kw, y, v, 15.5, CREAM, { ox: 0, weight: '600' })); };
      L.forEach(([k, v], i) => cell(-270, 110 + i * 22, k, v, 92));
      R.forEach(([k, v], i) => cell(24, 110 + i * 22, k, v, 116));
    }
    const back = woodButton(this, 0, 270, 'Back', () => this.show('main'), { w: 210, h: 54, size: 25, icon: 'm_ico_back' });
    P.add(back);
    return { root, menu: new Menu([music, sfx, quality, fs, mute, who, back], { onBack: () => this.show('main'), start: this.focusAt }), dim: 0.25, onShow: () => who.refresh() };
  }

  // ---- leaderboard: shared by everyone who plays (falls back to this device's scores offline)
  buildLeaderboard() {
    const root = this.add.container(0, 0).setDepth(60);
    const P = panel(this, 792, 362, 700, 664, 'Leaderboard'); root.add(P);
    const ids = ['overall', ...LEVEL_ORDER];
    let bi = 0, data = null, state = 'loading';
    const boardName = (id) => (id === 'overall' ? 'Overall' : LEVELS[id].name);
    const COLS = {
      world: [['#', -306, 0.5], ['Player', -280, 0], ['Score', 64, 1], ['Seeds', 136, 1], ['Time', 228, 1], ['Medal', 312, 1]],
      overall: [['#', -306, 0.5], ['Player', -280, 0], ['Score', 64, 1], ['Worlds', 180, 1], ['Seeds', 312, 1]],
    };
    const HY = -180, Y0 = -152, STEP = 28, MY = Y0 + 10 * STEP + 10;
    const heads = [], rows = [];
    for (let k = 0; k < 6; k++) { const h = body(this, 0, HY, '', 14, '#c9b29a', { weight: '800' }); P.add(h); heads.push(h); }
    for (let i = 0; i < 11; i++) {
      const y = i < 10 ? Y0 + i * STEP : MY;
      const strip = this.add.rectangle(0, y, 640, 25, 0xffffff, 0.06);
      const cells = [];
      for (let k = 0; k < 6; k++) cells.push(body(this, 0, y, '', 17, CREAM, { weight: '700' }));
      P.add([strip, ...cells]);
      rows.push({ strip, cells, y });
    }
    // a small crown for whoever leads the board
    const crown = this.add.graphics();
    const pts = [[-11, 7], [-13, -6], [-6, 0], [0, -9], [6, 0], [13, -6], [11, 7]].map(([x, y]) => new Phaser.Geom.Point(x, y));
    crown.fillStyle(0x2a160a, 1); crown.fillPoints(pts.map((q) => new Phaser.Geom.Point(q.x * 1.18, q.y * 1.22 + 0.6)), true);
    crown.fillStyle(0xffc23a, 1); crown.fillPoints(pts, true);
    crown.fillStyle(0xfff3b0, 1); crown.fillRect(-9, 3, 18, 2.4);
    const dots = body(this, -306, MY - 17, '· · ·', 13, '#c9b29a', { weight: '800' });
    const empty = body(this, 0, Y0 + 4 * STEP, '', 19, '#ffe9a8', { weight: '700', extra: { wordWrap: { width: 520 }, lineSpacing: 6 } });
    const status = body(this, 0, 170, '', 14.5, '#b8e87a', { weight: '800' });
    const rule = body(this, 0, 192, SCORE_RULE, 12.5, '#b8a898', { weight: '600', ...italic });
    const who = body(this, 0, 220, '', 16, '#f3dfc0', { weight: '700' });
    P.add([crown, dots, empty, status, rule, who]);

    const render = () => {
      const id = ids[bi], kind = id === 'overall' ? 'overall' : 'world', cols = COLS[kind];
      heads.forEach((h, k) => { const c = cols[k]; h.setVisible(!!c); if (c) h.setText(c[0]).setPosition(c[1], HY).setOrigin(c[2], 0.5); });
      const src = data || localBoards(), b = src.boards[id] || { top: [], count: 0, me: null };
      const myPub = src.offline ? 'local' : (getPlayer().pub || '');
      const list = b.top.slice(0, 10);
      const outside = b.me && !list.some((r) => r.pub === b.me.pub) ? b.me : null;
      crown.setVisible(false);
      rows.forEach((row, i) => {
        const d = i < 10 ? list[i] : outside;
        row.strip.setVisible(!!d);
        row.cells.forEach((c) => c.setVisible(false));
        if (!d) return;
        const you = !!myPub && d.pub === myPub, lead = d.rank === 1;
        const vals = kind === 'overall' ? [String(d.rank), d.name, fmtNum(d.score), `${d.worlds} of ${LEVEL_ORDER.length}`, fmtNum(d.seeds)]
          : [String(d.rank), d.name, fmtNum(d.score), String(d.seeds), fmtTime(d.time), MEDALS[d.medal] || ''];
        cols.forEach((c, k) => {
          row.cells[k].setVisible(true).setText(vals[k]).setOrigin(c[2], 0.5).setPosition(c[1] + (k === 1 && lead ? 30 : 0), row.y).setColor(you ? '#ffe36a' : lead ? '#fff3b0' : CREAM);
        });
        row.strip.setFillStyle(you ? 0xffc23a : 0xffffff, you ? 0.24 : (i % 2 ? 0.035 : 0.075));
        if (lead) crown.setVisible(true).setPosition(cols[1][1] + 12, row.y);
      });
      dots.setVisible(!!outside);
      const none = !list.length;
      empty.setVisible(none);
      if (none) empty.setText(state === 'loading' ? 'Fetching the board…' : src.offline ? 'Finish a world to put your score on the board.' : 'No scores here yet.\nBe the first!');
      if (state === 'loading') status.setText('Fetching the shared board…').setColor('#c9b29a');
      else if (src.offline) status.setText('Offline: showing the scores saved on this device.').setColor('#ffb98a');
      else status.setText(`${src.scope && src.scope !== 'live' ? 'Test board' : 'Shared board'} · ${b.count} ${b.count === 1 ? 'player' : 'players'} here · ${src.players} in all`).setColor('#b8e87a');
      who.setText(playerName() ? `Playing as  ${playerName()}` : 'No name yet: add one to join the board');
      nameBtn.label.setText(playerName() ? 'Change name' : 'Add name');
    };
    const alive = () => !!root.scene && this.mode === 'leaderboard';
    const refresh = async (force) => {
      state = 'loading'; render();
      let d = await fetchBoards(force);
      if (!root.scene) return;
      data = d; state = d ? 'online' : 'offline';
      if (alive()) render();
      if (d && await syncRuns(d)) {                       // sent something played offline or before a name was set
        d = await fetchBoards(true);
        if (!d || !root.scene) return;
        data = d;
        if (alive()) render();
      }
    };
    const board = choiceRow(this, -218, 'Board', () => boardName(ids[bi]), (d) => { bi = (bi + d + ids.length) % ids.length; render(); }, 600);
    const nameBtn = woodButton(this, -140, 270, 'Change name', () => changeName().then(() => { if (root.scene) refresh(true); }), { w: 252, h: 54, size: 23 });
    const back = woodButton(this, 150, 270, 'Back', () => this.show('main'), { w: 200, h: 54, size: 25, icon: 'm_ico_back' });
    P.add([board, nameBtn, back]);
    const onShow = () => {
      refresh(false);
      if (!playerName() && !askedName) ensureName({ sub: 'Add it to see yourself on the board with your team.' }).then(() => { if (root.scene) refresh(true); });
    };
    return { root, menu: new Menu([board, nameBtn, back], { onBack: () => this.show('main') }), dim: 0.25, onShow };
  }

  // ---- quit
  buildQuit() {
    const root = this.add.container(0, 0).setDepth(60);
    const P = panel(this, 792, 372, 560, 330, 'Leaving so soon?'); root.add(P);
    P.add(body(this, 0, -22, 'Moya will keep watch over the Wild\nuntil you come back.', 21, CREAM, { weight: '700', extra: { lineSpacing: 6 } }));
    const stay = woodButton(this, -122, 92, 'Stay', () => this.show('main'), { w: 210, h: 58, kind: 'gold', size: 28 });
    const quit = woodButton(this, 122, 92, 'Quit', () => this.show('bye'), { w: 210, h: 58, size: 28, icon: 'm_ico_door' });
    P.add([stay, quit]);
    return { root, menu: new Menu([stay, quit], { horizontal: true, onBack: () => this.show('main') }), dim: 0.3 };
  }
  buildBye() {
    const root = this.add.container(0, 0).setDepth(60);
    const P = panel(this, VIEW_W / 2, 360, 640, 360, 'Thanks for playing!'); root.add(P);
    P.add(body(this, 0, -14, 'The Wild Between will be waiting.\nYou can close this tab, or head straight back in.', 20, CREAM, { weight: '700', extra: { lineSpacing: 6 } }));
    const back = woodButton(this, 0, 104, 'Back to title', () => this.show('main'), { w: 290, h: 62, kind: 'gold', size: 28 });
    P.add(back);
    return { root, menu: new Menu([back], { onBack: () => this.show('main') }), dim: 0.62, hideDeco: true };
  }

  startLevel(id) {
    if (this.leaving) return;
    if (!playerName() && !askedName) { ensureName().then(() => { if (this.sys.isActive()) this.startLevel(id); }); return; }
    this.leaving = true;
    sound.unlock();
    const cam = this.cameras.main;
    cam.fadeOut(320, 20, 10, 34);
    cam.once('camerafadeoutcomplete', () => loadingThen(this, () => this.scene.start('Play', { level: id })));
  }

  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    const t = this.t;
    this.vista.update(t, dt);
    const o = this.vista.offset(0.22);
    if (this.hero) this.hero.draw(idlePose(t, { expr: 'smile', menu: true, lookX: Math.sin(t * 0.45) }), 372 + o.x, 474 + o.y);
    if (this.seedIcon) this.seedIcon.rotation = Math.sin(t * 1.6) * 0.12;
    if (this.artGlows) {
      for (const g of this.artGlows) g.setAlpha(0.13 + 0.11 * Math.sin(t * g.sp + g.ph));
      if (this.playGlow && this.modes.main && !this.modes.main.menu.b[0].hot) this.playGlow.setAlpha(0.2 + 0.16 * Math.sin(t * 2.6));
    }
    if (this.logo) {
      const L = this.logo, fy = Math.sin(t * 1.1) * 4;
      L.logo.y = L.ly + fy; L.glow.y = L.ly - 6 + fy; L.glow.setAlpha(0.26 + 0.08 * Math.sin(t * 1.7));
      L.swirl.setPosition(L.sx, L.sy + fy); L.swirl.rotation -= dt * 1.5; L.swirl.setScale(L.ss * (1 + 0.07 * Math.sin(t * 3.1)));
      if (this.playGlow && this.modes.main && !this.modes.main.menu.b[0].hot) this.playGlow.setAlpha(0.28 + 0.2 * Math.sin(t * 2.6));
    }
    // forest air with the odd bird call
    if (!this.ambOn && sound.ready) { this.ambOn = true; sound.loop('forest', true, { vol: 0.8 }); this.events.once('shutdown', () => { this.ambOn = false; sound.loop('forest', false); }); }
    this.birdT = (this.birdT ?? 2.5) - dt;
    if (this.birdT <= 0 && !this.leaving) { this.birdT = 2.2 + Math.random() * 4.5; sound.sfx('bird', { pitch: -3 + Math.random() * 8, pan: Math.random() * 1.6 - 0.8, vol: 0.6 + Math.random() * 0.5 }); }
    // now and then a soft magical chime
    this.chimeT = (this.chimeT ?? 5) - dt;
    if (this.chimeT <= 0 && !this.leaving) { this.chimeT = 7 + Math.random() * 7; sound.sfx('glimmer', { step: 4 + Math.floor(Math.random() * 6), vol: 0.22 }); }
    const m = this.modes[this.mode];
    if (m && m.menu && !this.leaving) m.menu.update();
  }
}

// 'Select' stays as a scene key (pause menu, results, ?scene=Select): it opens the world list.
export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }
  create() { this.scene.start('Title', { open: 'worlds' }); }
}

// ------------------------------------------------------------------------------------ Results
export class ResultsScene extends Phaser.Scene {
  constructor() { super('Results'); }
  init(data) { this.r = data; }
  create() {
    const r = this.r;
    this.t = 0; this.leaving = false;
    sound.playMusic('results');          // a short victory fanfare, played once
    const cam = setupCamera(this);
    ensureUiArt(this);
    if (this.textures.exists('menu_bg_soft') && !/[?&]oldmenu/.test(location.search)) {
      this.add.image(VIEW_W / 2, VIEW_H / 2, 'menu_bg_soft').setDisplaySize(VIEW_W + 2, VIEW_H + 2).setDepth(-60);
      this.vista = { update() {} };
    } else this.vista = new Vista(this, { cliff: false, dim: 0.32, low: getSettings().quality === 'low' });
    const pct = r.total ? r.acorns / r.total : 1;
    r.medal = pct >= 0.9 && r.jars >= r.jarsTotal ? 3 : pct >= 0.6 ? 2 : 1;
    storeResult(r.level, r);

    const cx = VIEW_W / 2;
    const P = panel(this, cx, 384, 800, 500).setDepth(60);
    const title = this.add.container(cx, 132).setDepth(62);
    title.add(bimg(this, 0, 0, plankTex(this, 440, 72, 'gold', false)));
    title.add(txt(this, 0, -2, 'World complete!', 40, '#fffbe8', { stroke: '#8a3f0e', thick: 6, shadow: true }));
    P.add(head(this, 0, -178, (LEVELS[r.level] && LEVELS[r.level].name) || '', 27, GOLD));
    const glow = bimg(this, -236, 60, 'm_glow').setBlendMode('ADD').setAlpha(0.45);
    glow.setScale(glow.baseScale * 1.5, glow.baseScale * 3.6);
    P.add(glow);
    this.hero = new HeroSprite(this, 'heroWin', 64, 2.1);

    const rows = [
      ['icon_acorn', `${r.acorns} / ${r.total}`, 'seeds', 1.5],
      ['icon_jar', `${r.jars} / ${r.jarsTotal}`, 'critters freed', 1.5],
      ['m_ico_clock', fmtTime(r.time), 'time', 0.9],
    ].filter((row) => row[0] !== 'icon_jar' || r.jarsTotal > 0);
    rows.forEach(([icon, val, label, sc], i) => {
      const y = -108 + i * 80;
      const im = bimg(this, -44, y, icon); im.setScale(im.baseScale * sc);
      const v = txt(this, 0, y - 4, val, 42, '#fff6dc', { ox: 0, thick: 6, shadow: true }).setAlpha(0);
      const l = body(this, 2, y + 28, label, 16, '#c9b29a', { ox: 0, weight: '800' });
      P.add([im, v, l]);
      this.tweens.add({ targets: v, alpha: 1, x: { from: 40, to: 0 }, delay: 350 + i * 280, duration: 300, onStart: () => sound.sfx('pop') });
    });
    const medalCol = ['', '#f0a66a', '#e6eef8', '#ffd84a'][r.medal];
    const m = txt(this, 250, -52, `${MEDALS[r.medal]}!`, 58, medalCol, { thick: 8, shadow: true }).setAlpha(0).setRotation(-0.12);
    const ms = body(this, 250, 0, 'medal', 17, '#c9b29a', { weight: '800' }).setAlpha(0);
    P.add([m, ms]);
    this.tweens.add({ targets: m, alpha: 1, scale: { from: 2.2, to: 1 }, delay: 1300, duration: 380, ease: 'Back.easeOut', onStart: () => sound.sfx('medal') });
    this.tweens.add({ targets: ms, alpha: 1, delay: 1500, duration: 300 });

    // score for the shared leaderboard (kept on this device too)
    const run = { seeds: r.acorns, jars: r.jars, time: r.time, medal: r.medal };
    const { score, best } = recordRun(r.level, run);
    const scoreT = txt(this, 250, 58, fmtNum(score), 40, '#ffe36a', { thick: 6, shadow: true }).setAlpha(0);
    const scoreL = body(this, 250, 90, best ? 'score · your best' : 'score', 16, '#c9b29a', { weight: '800' }).setAlpha(0);
    const rankT = body(this, 250, 122, '', 15, '#f3dfc0', { weight: '800', align: 'center', extra: { wordWrap: { width: 290 }, lineSpacing: 1 } }).setAlpha(0);
    P.add([scoreT, scoreL, rankT]);
    this.tweens.add({ targets: [scoreT, scoreL, rankT], alpha: 1, delay: 1750, duration: 320 });
    const say = (str, col) => { if (!rankT.scene) return; rankT.setText(str); rankT.setColor(col || '#f3dfc0'); };
    const send = async () => {
      if (!playerName()) { say('Add your name in Settings to join the leaderboard', '#ffb98a'); return; }
      say('Sending to the leaderboard…');
      const res = await submitRun(r.level, run);
      if (res) say(`World rank #${res.rank} of ${res.count}${res.overall ? ` · Overall #${res.overall.rank}` : ''}`, '#b8e87a');
      else say(isOnline() === false ? 'Offline: saved on this device' : 'Saved on this device', '#c9b29a');
    };
    if (playerName() || askedAtResults) send();
    else {
      askedAtResults = true;
      this.time.delayedCall(2300, () => {
        if (this.leaving) { send(); return; }
        askName({ title: 'Put your score on the board?', sub: 'Add your name and your team will see how you did.' }).then((n) => { if (n) setPlayerName(n); send(); });
      });
    }

    const next = LEVEL_ORDER[LEVEL_ORDER.indexOf(r.level) + 1];
    const btns = [];
    if (next) btns.push(woodButton(this, 0, 0, 'Next world', () => this.go('Play', { level: next }), { w: 232, h: 60, kind: 'gold', size: 26, icon: 'm_ico_next' }));
    btns.push(woodButton(this, 0, 0, 'Play again', () => this.go('Play', { level: r.level }), { w: 232, h: 60, size: 26, icon: 'm_ico_retry' }));
    btns.push(woodButton(this, 0, 0, 'Worlds', () => this.go('Select'), { w: 232, h: 60, size: 26, icon: 'm_ico_map' }));
    btns.forEach((b, i) => b.setPosition((i - (btns.length - 1) / 2) * 250, 190));
    P.add(btns);
    this.menu = new Menu(btns, { horizontal: true });
    this.menu.armed = true;
    sound.playMusic('title');
    cam.fadeIn(400, 255, 240, 214);
  }
  go(key, data) {
    if (this.leaving) return;
    this.leaving = true;
    const cam = this.cameras.main;
    cam.fadeOut(300, 20, 10, 34);
    cam.once('camerafadeoutcomplete', () => (key === 'Play' ? loadingThen(this, () => this.scene.start(key, data)) : this.scene.start(key, data)));
  }
  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    this.vista.update(this.t, dt);
    const hop = Math.abs(Math.sin(this.t * 4)) * 26;
    this.hero.draw(idlePose(this.t, { state: hop > 6 ? 'jump' : 'win', expr: 'happy', squash: hop < 4 ? 0.9 : 1.05 }), VIEW_W / 2 - 236, 488 - hop);
    if (!this.leaving) this.menu.update();
  }
}
