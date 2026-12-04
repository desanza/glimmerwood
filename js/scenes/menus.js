// Title screen (main menu, world select, settings, leaderboard, quit) and the results screen.
import { view, bimg, setCamTopLeft, VIEW_W, VIEW_H } from '../engine/view.js';
import { sound } from '../game/sound.js';
import { HeroSprite, idlePose } from '../game/herotex.js';
import { LEVELS, LEVEL_ORDER } from '../game/levels.js';
import { Vista, LOGO, ensureUiArt, panelTex, plankTex } from '../art/menuart.js';
import {
  txt, body, head, woodButton, panel, sliderRow, choiceRow, Menu, fmtTime, loadSave, storeResult, loadingThen,
  getSettings, saveSettings, applySettings, getLeaderboard, GOLD, CREAM,
} from './ui.js';

const WORLDS = [
  { id: 'sky', art: 'm_world_sky', blurb: 'Bounce, glide and wall-jump across the floating ruins.' },
  { id: 'groove', art: 'm_world_groove', blurb: 'Run to the beat. Every jump lands on the music.' },
  { id: 'chase', art: 'm_world_chase', blurb: 'The Gobbler King wakes. Run, and don’t look back.' },
  { id: 'coast', art: 'm_world_coast', name: 'The Sunken Coast', blurb: 'Drowned temples under a turquoise tide.', locked: true },
];
const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];
const italic = { extra: { fontStyle: 'italic 700' } };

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
    this.vista = new Vista(this, { low: this.low });
    this.hero = new HeroSprite(this, 'heroTitle', 21, 2.3);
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
    const credit = body(this, VIEW_W - 20, VIEW_H - 15, 'Made with Claude · art and music generated in code', 14, '#ffffff', { ox: 1, weight: '600' }).setAlpha(0.85);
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
    this.tweens.add({ targets: this.dim, alpha: cur.dim || 0, duration: 220 });
    this.deco.setVisible(!cur.hideDeco);
    if (this.sparks) this.sparks.setVisible(mode === 'main');
    this.vista.setRays(!cur.hideDeco);
  }

  // ---- main menu: logo + five buttons
  buildMain() {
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
    WORLDS.forEach((w, i) => {
      const x = VIEW_W / 2 + (i - 1.5) * 296, y = 374;
      const c = this.add.container(x, y);
      const glow = bimg(this, 0, 4, 'm_glow').setBlendMode('ADD').setAlpha(0);
      glow.setScale(glow.baseScale * 1.9, glow.baseScale * 4.8);
      const bg = bimg(this, 0, 0, panelTex(this, 268, 424));
      const art = bimg(this, 0, -118, w.art);
      const name = w.locked ? w.name : LEVELS[w.id].name;
      const nameT = head(this, 0, -8, name, 25, w.locked ? '#c9b8a8' : CREAM, { extra: { wordWrap: { width: 232 } } });
      const blurb = body(this, 0, 62, w.blurb, 16, w.locked ? '#a898a0' : '#f3dfc0', { weight: '600', extra: { wordWrap: { width: 222 }, lineSpacing: 3 } });
      const s = save[w.id];
      const best = w.locked ? '' : (s && s.done ? `${MEDALS[s.medal || 1]} · ${s.acorns}/${s.total} seeds · ${fmtTime(s.time)}` : 'Not played yet');
      const bestT = body(this, 0, 122, best, 14.5, s && s.done ? '#b8e87a' : '#c9b29a', { weight: '800' });
      const tag = bimg(this, 0, 166, plankTex(this, 150, 40, w.locked ? 'dark' : 'gold', false));
      const tagT = txt(this, 0, 165, w.locked ? 'COMING SOON' : 'PLAY', w.locked ? 17 : 22, w.locked ? '#c9b8a8' : '#fffbe8', { stroke: w.locked ? '#1a0c06' : '#8a3f0e', thick: 4 });
      const badge = this.add.graphics();
      badge.fillStyle(0x24140a, 1); badge.fillCircle(-110, -186, 23); badge.fillStyle(w.locked ? 0x6a5a66 : 0xffb23a, 1); badge.fillCircle(-110, -187, 19);
      const num = txt(this, -110, -188, String(i + 1), 26, '#fffbe8', { stroke: '#5a2a08', thick: 4 });
      c.add([glow, bg, art, nameT, blurb, bestT, tag, tagT, badge, num]);
      if (w.locked) {
        art.setTint(0x6f6f96);
        const lockBg = this.add.circle(0, -118, 30, 0x140a22, 0.75);
        const lock = bimg(this, 0, -118, 'm_ico_lock');
        c.add([lockBg, lock]);
        c.setAlpha(0.86);
      } else {
        c.setSize(268, 424).setInteractive({ useHandCursor: true });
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
    const P = panel(this, 792, 362, 664, 600, 'Settings'); root.add(P);
    const st = getSettings;
    const music = sliderRow(this, -186, 'Music volume', () => st().music, (v) => saveSettings({ music: v }));
    const sfx = sliderRow(this, -140, 'Sound effects', () => st().sfx, (v) => saveSettings({ sfx: v }));
    // changing quality rebuilds the title right away (fewer rays, sparkles, butterflies and leaves on Low)
    const quality = choiceRow(this, -94, 'Graphics quality', () => (st().quality === 'low' ? 'Low' : 'High'), () => {
      saveSettings({ quality: st().quality === 'low' ? 'high' : 'low' });
      this.time.delayedCall(120, () => this.scene.restart({ open: 'settings', focus: 2 }));
    });
    const fs = choiceRow(this, -48, 'Fullscreen', () => (document.fullscreenElement ? 'On' : 'Off'), () => toggleFullscreen());
    const mute = choiceRow(this, -2, 'Sound', () => (st().muted ? 'Muted' : 'On'), () => saveSettings({ muted: !st().muted }));
    this.fsRow = fs;
    P.add([music, sfx, quality, fs, mute]);
    P.add(this.add.rectangle(0, 30, 554, 2, 0xffd98a, 0.25));
    P.add(head(this, -270, 56, 'Controls', 24, GOLD, { ox: 0 }));
    if (view.isTouch) {
      P.add(body(this, -270, 122, 'Use the on-screen buttons:\n◀ ▶  run        ⬆  jump (tap again in the air and hold to glide)\n✊  punch        II  pause', 17, CREAM, { ox: 0, align: 'left', weight: '600', extra: { lineSpacing: 8 } }));
    } else {
      const L = [['Run', '← →  or  A D'], ['Jump', 'Space,  ↑  or  W'], ['Glide', 'jump again in the air, hold'], ['Wall-jump', 'jump off a wall'], ['Sprint', 'hold Shift']];
      const R = [['Punch', 'X'], ['Punch up', 'hold ↑ and press X'], ['Ground pound', '↓ + X in the air'], ['Pause', 'Esc  or  P'], ['Fullscreen', 'F']];
      const cell = (x, y, k, v, kw) => { P.add(body(this, x, y, k, 15.5, '#ffd98a', { ox: 0, weight: '800' })); P.add(body(this, x + kw, y, v, 15.5, CREAM, { ox: 0, weight: '600' })); };
      L.forEach(([k, v], i) => cell(-270, 92 + i * 25, k, v, 92));
      R.forEach(([k, v], i) => cell(24, 92 + i * 25, k, v, 116));
    }
    const back = woodButton(this, 0, 246, 'Back', () => this.show('main'), { w: 210, h: 54, size: 25, icon: 'm_ico_back' });
    P.add(back);
    return { root, menu: new Menu([music, sfx, quality, fs, mute, back], { onBack: () => this.show('main'), start: this.focusAt }), dim: 0.25 };
  }

  // ---- leaderboard (local scores + labelled demo rows)
  buildLeaderboard() {
    const root = this.add.container(0, 0).setDepth(60);
    const P = panel(this, 792, 362, 664, 580, 'Leaderboard'); root.add(P);
    const ids = LEVEL_ORDER; let wi = 0;
    const cols = [[-262, 0], [-214, 0], [70, 1], [168, 1], [270, 1]];
    ['#', 'Player', 'Seeds', 'Time', 'Score'].forEach((h, k) => P.add(body(this, cols[k][0], -116, h, 15, '#c9b29a', { ox: cols[k][1], weight: '800' })));
    const rows = [];
    for (let i = 0; i < 5; i++) {
      const y = -78 + i * 44;
      const strip = this.add.rectangle(0, y, 580, 38, 0xffffff, i % 2 ? 0.04 : 0.08);
      const cells = cols.map(([x, ox]) => body(this, x, y, '', 19, CREAM, { ox, weight: '700' }));
      const tag = body(this, 0, y, '', 13, '#b8a898', { ox: 0, ...italic });
      P.add([strip, ...cells, tag]);
      rows.push({ strip, cells, tag });
    }
    const render = () => {
      const data = getLeaderboard(ids[wi]);
      rows.forEach((r, i) => {
        const d = data[i];
        r.strip.setVisible(!!d); r.tag.setVisible(!!d && d.demo); r.cells.forEach((c) => c.setVisible(!!d));
        if (!d) return;
        const vals = [String(i + 1), d.name, String(d.seeds), fmtTime(d.time), String(d.score)];
        r.cells.forEach((c, k) => { c.setText(vals[k]); c.setColor(d.you ? '#ffe36a' : CREAM); });
        r.strip.setFillStyle(d.you ? 0xffc23a : 0xffffff, d.you ? 0.2 : (i % 2 ? 0.04 : 0.08));
        r.tag.setText('demo').setPosition(r.cells[1].x + r.cells[1].width + 10, r.cells[1].y + 2);
      });
      empty.setVisible(!data.some((d) => d.you));
    };
    const world = choiceRow(this, -164, 'World', () => LEVELS[ids[wi]].name, (d) => { wi = (wi + d + ids.length) % ids.length; render(); }, 560);
    const empty = body(this, 0, 150, 'Finish this world to put your own score on the board.', 16, '#ffe9a8', { weight: '700' });
    const note = body(this, 0, 182, 'Scores are kept on this device. Rows marked “demo” are examples.', 14, '#b8a898', { weight: '600', ...italic });
    const back = woodButton(this, 0, 236, 'Back', () => this.show('main'), { w: 210, h: 54, size: 25, icon: 'm_ico_back' });
    P.add([world, empty, note, back]);
    return { root, menu: new Menu([world, back], { onBack: () => this.show('main') }), dim: 0.25, onShow: render };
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
    this.hero.draw(idlePose(t, { expr: 'smile', menu: true, lookX: Math.sin(t * 0.45) }), 372 + o.x, 474 + o.y);
    this.seedIcon.rotation = Math.sin(t * 1.6) * 0.12;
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
    const cam = setupCamera(this);
    ensureUiArt(this);
    this.vista = new Vista(this, { cliff: false, dim: 0.32, low: getSettings().quality === 'low' });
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
