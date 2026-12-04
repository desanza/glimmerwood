// Title, level select and results screens.
import { view, bimg, setCamTopLeft, VIEW_W, VIEW_H } from '../engine/view.js';
import { input } from '../engine/input.js';
import { sound } from '../game/sound.js';
import { makeBackdrop } from '../art/backdrops.js';
import { HeroSprite, idlePose } from '../game/herotex.js';
import { LEVELS, LEVEL_ORDER } from '../game/levels.js';
import { Parallax } from './parallax.js';
import { txt, button, Menu, fmtTime, loadSave, storeResult, loadingThen } from './ui.js';

function skyScene(scene) {
  const cam = scene.cameras.main;
  cam.setZoom(view.zoom);
  setCamTopLeft(cam, 0, 0);
  const px = new Parallax(scene, makeBackdrop(scene, 'sky'), 0);
  return px;
}

// ------------------------------------------------------------------------------------- Title
export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    this.t = 0;
    this.px = skyScene(this);
    this.island = bimg(this, 900, 470, 'island').setDepth(20);
    this.hero = new HeroSprite(this, 'heroTitle', 30, 1.6);
    this.logo = bimg(this, VIEW_W / 2 - 150, 175, 'logo').setDepth(950);
    this.logo.setScale(this.logo.baseScale * 0.82);
    const prompt = view.isTouch ? 'Tap to play' : 'Press SPACE to play';
    this.prompt = txt(this, VIEW_W / 2 - 150, 520, prompt, 40, '#ffffff').setDepth(950);
    this.credit = txt(this, 24, VIEW_H - 22, 'Made with Claude · art & music generated in code', 18, '#ffffff', { ox: 0, thick: 4 }).setDepth(950).setAlpha(0.85);
    this.started = false;
    this.input.on('pointerdown', () => this.go());
    sound.playMusic('title');
    this.cameras.main.fadeIn(500, 20, 10, 40);
  }
  go() {
    if (this.started) return;
    this.started = true;
    sound.unlock();
    sound.sfx('ui_select');
    this.cameras.main.fadeOut(300, 20, 10, 40);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Select'));
  }
  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    this.px.update(this.t * 40, 0, this.t);
    setCamTopLeft(this.cameras.main, this.t * 40, 0);
    // keep menu items in view as the camera drifts
    const cx = this.t * 40;
    const bob = Math.sin(this.t * 1.2) * 10;
    this.island.setPosition(cx + 930, 520 + bob);
    this.hero.draw(idlePose(this.t, { expr: 'smile' }), cx + 930, 520 + bob - 2);
    this.logo.setPosition(cx + VIEW_W / 2 - 170, 190 + Math.sin(this.t * 1.6) * 5);
    this.logo.rotation = Math.sin(this.t * 0.9) * 0.015;
    this.prompt.setPosition(cx + VIEW_W / 2 - 170, 470).setAlpha(0.55 + 0.45 * Math.sin(this.t * 4));
    this.credit.setPosition(cx + 24, VIEW_H - 22);
    if (input.pressed.confirm || input.pressed.jump || input.pressed.attack) this.go();
  }
}

// ------------------------------------------------------------------------------- Level select
const CARD_INFO = {
  sky: { blurb: 'Bounce, glide and wall-jump\nacross the floating ruins.', color: 0x7fd4ff },
  groove: { blurb: 'Run to the beat! Every jump\nlands on the music.', color: 0xffc93c },
  chase: { blurb: 'The Gobbler King wakes up.\nRun. Don’t look back!', color: 0xff8a6a },
};

export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }
  create() {
    this.t = 0;
    this.px = skyScene(this);
    const save = loadSave();
    txt(this, VIEW_W / 2, 80, 'Choose a level', 56, '#ffe36a').setDepth(950);
    const n = LEVEL_ORDER.length;
    const cards = [];
    LEVEL_ORDER.forEach((id, i) => {
      const L = LEVELS[id], info = CARD_INFO[id] || { blurb: '', color: 0xffffff };
      const x = VIEW_W / 2 + (i - (n - 1) / 2) * 380, y = 360;
      const c = this.add.container(x, y).setDepth(940);
      const g = this.add.graphics();
      const draw = (hot) => {
        g.clear();
        g.fillStyle(0x2a1630, 1); g.fillRoundedRect(-170, -190, 340, 390, 34);
        g.fillStyle(hot ? 0xffffff : 0xfff3d6, 1); g.fillRoundedRect(-162, -182, 324, 374, 28);
        g.fillStyle(0x2a1630, 1); g.fillRoundedRect(-154, -174, 308, 158, 26);
      };
      draw(false);
      const art = bimg(this, 0, -95, `thumb_${id}`);
      const badge = this.add.graphics();
      badge.fillStyle(0x2a1630, 1); badge.fillCircle(-122, -146, 30);
      badge.fillStyle(info.color, 1); badge.fillCircle(-122, -148, 25);
      const num = txt(this, -122, -148, String(i + 1), 40, '#ffffff');
      const name = txt(this, 0, 18, L.name, 38, '#2a1630', { stroke: '#ffffff', thick: 0 });
      const blurb = txt(this, 0, 82, info.blurb, 20, '#5a3a5a', { font: 'Fredoka', thick: 0, extra: { fontStyle: '600' } });
      const s = save[id];
      const medal = s ? ['', 'Bronze', 'Silver', 'Gold'][s.medal || 1] : '';
      const best = s ? `${medal} · ${s.acorns}/${s.total} acorns · ${fmtTime(s.time)}` : 'Not played yet';
      const bestTxt = txt(this, 0, 150, best, 19, s ? '#2a7a3a' : '#9a7a9a', { font: 'Fredoka', thick: 0, extra: { fontStyle: '700' } });
      c.add([g, art, badge, num, name, blurb, bestTxt]);
      c.setSize(340, 390).setInteractive({ useHandCursor: true });
      c.setHot = (hot) => { draw(hot); this.tweens.add({ targets: c, scale: hot ? 1.06 : 1, y: hot ? y - 10 : y, duration: 160, ease: 'Back.easeOut' }); };
      c.pick = () => this.start(id);
      c.on('pointerover', () => this.menu.focus(i));
      c.on('pointerdown', () => { sound.sfx('ui_select'); this.start(id); });
      cards.push(c);
    });
    this.menu = new Menu(cards, true);
    const hint = view.isTouch ? 'Tap a level to play' : '← →  choose     SPACE  play     F  fullscreen';
    txt(this, VIEW_W / 2, VIEW_H - 50, hint, 24, '#ffffff', { thick: 5 }).setDepth(950);
    const back = button(this, 90, 60, 120, 50, 'Back', () => this.scene.start('Title'), 0xff9ac2).setDepth(960);
    this.back = back;
    this.leaving = false;
    if (sound.currentMusic() !== 'title') sound.playMusic('title');
    this.cameras.main.fadeIn(300, 20, 10, 40);
  }
  start(id) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 20, 10, 40);
    this.cameras.main.once('camerafadeoutcomplete', () => loadingThen(this, () => this.scene.start('Play', { level: id })));
  }
  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    this.px.update(0, 0, this.t);
    if (!this.leaving) this.menu.update();
    if (input.pressed.back) this.scene.start('Title');
  }
}

// ------------------------------------------------------------------------------------ Results
export class ResultsScene extends Phaser.Scene {
  constructor() { super('Results'); }
  init(data) { this.r = data; }
  create() {
    const r = this.r;
    this.t = 0;
    this.px = skyScene(this);
    const pct = r.total ? r.acorns / r.total : 1;
    r.medal = pct >= 0.9 && r.jars >= r.jarsTotal ? 3 : pct >= 0.6 ? 2 : 1;
    storeResult(r.level, r);

    const g = this.add.graphics().setDepth(930);
    g.fillStyle(0x2a1630, 1); g.fillRoundedRect(VIEW_W / 2 - 390, 120, 780, 500, 40);
    g.fillStyle(0xfff3d6, 1); g.fillRoundedRect(VIEW_W / 2 - 380, 128, 760, 484, 34);
    g.fillStyle(0xffe9b8, 1); g.fillRoundedRect(VIEW_W / 2 - 360, 190, 250, 300, 28);
    txt(this, VIEW_W / 2, 110, 'Level complete!', 64, '#ffe36a').setDepth(950);
    this.hero = new HeroSprite(this, 'heroWin', 941, 2.1);

    const rows = [
      ['icon_acorn', `${r.acorns} / ${r.total}`, 'acorns'],
      ['icon_jar', `${r.jars} / ${r.jarsTotal}`, 'critters freed'],
      [null, fmtTime(r.time), 'time'],
    ].filter((row) => row[0] !== 'icon_jar' || r.jarsTotal > 0);
    rows.forEach(([icon, val, label], i) => {
      const y = 240 + i * 78;
      if (icon) { const im = bimg(this, VIEW_W / 2 - 40, y, icon).setDepth(940); im.setScale(im.baseScale * 1.5); }
      else txt(this, VIEW_W / 2 - 40, y, '◷', 40, '#2a1630', { thick: 0 }).setDepth(940);
      const v = txt(this, VIEW_W / 2 + 4, y, val, 44, '#2a1630', { ox: 0, stroke: '#ffffff', thick: 0 }).setDepth(940).setAlpha(0);
      txt(this, VIEW_W / 2 + 4, y + 30, label, 18, '#8a6a8a', { ox: 0, font: 'Fredoka', thick: 0, extra: { fontStyle: '700' } }).setDepth(940);
      this.tweens.add({ targets: v, alpha: 1, x: { from: VIEW_W / 2 + 40, to: VIEW_W / 2 + 4 }, delay: 300 + i * 280, duration: 300, onStart: () => sound.sfx('pop') });
    });

    const medalName = ['', 'Bronze', 'Silver', 'Gold'][r.medal];
    const medalCol = ['', '#e0965a', '#dfe7f2', '#ffd84a'][r.medal];
    const m = txt(this, VIEW_W / 2 + 250, 330, `${medalName}!`, 56, medalCol).setDepth(942).setAlpha(0).setRotation(-0.12);
    this.tweens.add({ targets: m, alpha: 1, scale: { from: 2.2, to: 1 }, delay: 1250, duration: 380, ease: 'Back.easeOut', onStart: () => sound.sfx('medal') });

    const idx = LEVEL_ORDER.indexOf(r.level);
    const next = LEVEL_ORDER[idx + 1];
    const btns = [];
    if (next) btns.push(button(this, 0, 0, 220, 58, 'Next level', () => this.go('Play', { level: next })));
    btns.push(button(this, 0, 0, 220, 58, 'Play again', () => this.go('Play', { level: r.level }), 0x8fe36a));
    btns.push(button(this, 0, 0, 220, 58, 'Levels', () => this.go('Select'), 0xff9ac2));
    btns.forEach((b, i) => { b.setPosition(VIEW_W / 2 + (i - (btns.length - 1) / 2) * 236, 560).setDepth(945); });
    this.menu = new Menu(btns, true);
    this.leaving = false;
    sound.playMusic('title');
    this.cameras.main.fadeIn(400, 255, 246, 220);
  }
  go(key, data) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 20, 10, 40);
    this.cameras.main.once('camerafadeoutcomplete', () => (key === 'Play' ? loadingThen(this, () => this.scene.start(key, data)) : this.scene.start(key, data)));
  }
  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    this.px.update(0, 0, this.t);
    const hop = Math.abs(Math.sin(this.t * 4)) * 26;
    this.hero.draw(idlePose(this.t, { state: hop > 6 ? 'jump' : 'win', expr: 'happy', squash: hop < 4 ? 0.9 : 1.05 }), VIEW_W / 2 - 235, 452 - hop);
    if (!this.leaving) this.menu.update();
  }
}
