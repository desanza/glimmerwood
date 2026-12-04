// HUD overlay on top of Play: portrait, acorns, hearts, critter jars, timer, pause menu, toasts.
import { view, bimg, setCamTopLeft, VIEW_W, VIEW_H } from '../engine/view.js';
import { input } from '../engine/input.js';
import { sound } from '../game/sound.js';
import { txt, button, Menu, fmtTime } from './ui.js';

export class HUDScene extends Phaser.Scene {
  constructor() { super('HUD'); }
  init(data) { this.play = data.play; }

  create() {
    const cam = this.cameras.main;
    cam.setZoom(view.zoom);
    setCamTopLeft(cam, 0, 0);
    this.paused = false;

    // portrait badge + acorn counter
    this.portrait = bimg(this, 66, 64, 'portrait');
    this.acornIcon = bimg(this, 144, 46, 'icon_acorn');
    this.acornTxt = txt(this, 170, 48, '× 0', 40, '#fff8de', { ox: 0 });
    // hearts
    this.hearts = [];
    for (let i = 0; i < 3; i++) this.hearts.push(bimg(this, 140 + i * 36, 96, 'icon_heart'));
    // critter jars (only when the level has some)
    this.jarIcon = bimg(this, 268, 96, 'icon_jar');
    this.jarTxt = txt(this, 290, 98, '0/3', 26, '#c9f4ff', { ox: 0 });
    if (!this.play.state.jarsTotal) { this.jarIcon.setVisible(false); this.jarTxt.setVisible(false); }

    // timer pill + pause button
    const g = this.add.graphics();
    g.fillStyle(0x2a1630, 0.55); g.fillRoundedRect(VIEW_W - 268, 24, 166, 48, 24);
    this.timeTxt = txt(this, VIEW_W - 185, 49, '0:00.00', 28, '#ffffff', { font: 'Fredoka', thick: 0, extra: { fontStyle: '700' } });
    const pb = this.add.graphics();
    pb.fillStyle(0x2a1630, 1); pb.fillCircle(0, 2, 30);
    pb.fillStyle(0xffc93c, 1); pb.fillCircle(0, 0, 26);
    pb.fillStyle(0x2a1630, 1); pb.fillRoundedRect(-9, -11, 6, 22, 3); pb.fillRoundedRect(3, -11, 6, 22, 3);
    this.pauseBtn = this.add.container(VIEW_W - 58, 48, [pb]).setSize(64, 64).setInteractive({ useHandCursor: true });
    this.pauseBtn.on('pointerdown', () => { if (!this.paused) this.play.pauseGame(); });
    if (view.isTouch) this.pauseBtn.setVisible(false); // phones use the bigger on-screen pause button

    // beat dots for music levels
    this.dots = [];
    if (this.play.mx) {
      for (let i = 0; i < 4; i++) this.dots.push(this.add.circle(VIEW_W / 2 - 54 + i * 36, VIEW_H - 34, 11, 0xffffff, 1).setStrokeStyle(4, 0x2a1630));
    }
    // toast
    this.toastTxt = txt(this, VIEW_W / 2, 140, '', 44, '#fff6b0').setAlpha(0);
    this.lastToast = null;
    this.shown = { acorns: 0 };
    this.pauseUI = null;

    // level name + tip, shown for a few seconds
    const def = this.play.def;
    const tip = (view.isTouch && def.tipTouch) || def.tip || '';
    const name = txt(this, VIEW_W / 2, 0, def.name, 60, '#ffe36a');
    const tipTxt = txt(this, VIEW_W / 2, 52, tip, 24, '#ffffff', { font: 'Fredoka', thick: 6, extra: { fontStyle: '700', wordWrap: { width: 900 } } });
    const banner = this.add.container(0, 200, [name, tipTxt]).setAlpha(0);
    this.tweens.add({ targets: banner, alpha: 1, y: 215, duration: 350, delay: 250, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: banner, alpha: 0, y: 195, duration: 450, delay: 3900, onComplete: () => banner.destroy() });
  }

  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    const P = this.play, S = P.state, p = P.player;
    if (this.paused) { if (this.menu) this.menu.update(); if (input.pressed.pause || input.pressed.back) this.resume(); return; }

    // acorn count rolls up
    if (this.shown.acorns !== S.acorns) { this.shown.acorns = S.acorns; this.acornTxt.setText(`× ${S.acorns}`); }
    S.bump = Math.max(0, S.bump - dt * 4);
    const k = 1 + Math.sin(S.bump * Math.PI) * 0.25;
    this.acornTxt.setScale(k); this.acornIcon.setScale(this.acornIcon.baseScale * k);
    this.acornIcon.rotation = Math.sin(time / 400) * 0.08;

    for (let i = 0; i < 3; i++) {
      const h = this.hearts[i];
      h.setTexture(i < p.hearts ? 'icon_heart' : 'icon_heart_empty');
      const beat = i < p.hearts ? 1 + Math.max(0, Math.sin(time / 180 + i)) * (p.hearts === 1 ? 0.18 : 0.04) : 1;
      h.setScale(h.baseScale * (beat + S.heartBump * 0.4));
    }
    S.heartBump = Math.max(0, S.heartBump - dt * 3);
    this.jarTxt.setText(`${S.jars}/${S.jarsTotal}`);
    S.jarBump = Math.max(0, S.jarBump - dt * 2.5);
    this.jarIcon.setScale(this.jarIcon.baseScale * (1 + Math.sin(S.jarBump * Math.PI) * 0.4));
    this.timeTxt.setText(fmtTime(S.time));
    if (this.dots.length) {
      const M = P.mx, cur = ((Math.floor(M.beat) % 4) + 4) % 4;
      this.dots.forEach((d, i) => {
        const on = i === cur;
        d.setFillStyle(on ? (i === 0 ? 0xffd84a : 0x7fe0ff) : 0xffffff, on ? 1 : 0.35);
        d.setScale(on ? 1 + 0.5 * M.pulse : 0.8);
      });
    }
    this.portrait.rotation = Math.sin(time / 700) * 0.04;

    // toast
    if (S.toast && S.toast !== this.lastToast) {
      this.lastToast = S.toast;
      const big = S.toast.big;
      this.toastTxt.setText(S.toast.msg).setAlpha(1).setScale(0.4).setY(big ? 420 : 150).setFontSize(big ? 110 : 44).setStroke('#2a1630', big ? 18 : 9);
      this.tweens.killTweensOf(this.toastTxt);
      this.tweens.add({ targets: this.toastTxt, scale: 1, duration: big ? 220 : 380, ease: 'Back.easeOut' });
      this.tweens.add({ targets: this.toastTxt, alpha: 0, y: big ? 390 : 120, delay: big ? 260 : 1100, duration: big ? 220 : 400 });
    }
  }

  showPause(on) {
    this.paused = on;
    if (on) {
      const ui = this.add.container(0, 0).setDepth(100);
      const dim = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + 40, VIEW_H + 40, 0x1a0c2a, 0.6).setInteractive();
      const panel = this.add.graphics();
      panel.fillStyle(0x2a1630, 1); panel.fillRoundedRect(VIEW_W / 2 - 220, 150, 440, 430, 36);
      panel.fillStyle(0x4a2a6a, 1); panel.fillRoundedRect(VIEW_W / 2 - 210, 158, 420, 414, 30);
      const title = txt(this, VIEW_W / 2, 215, 'Paused', 58, '#ffe36a');
      const muteLabel = () => (sound.isMuted() ? 'Sound: Off' : 'Sound: On');
      const bResume = button(this, VIEW_W / 2, 305, 300, 60, 'Resume', () => this.resume());
      const bRestart = button(this, VIEW_W / 2, 380, 300, 60, 'Restart level', () => this.leave('restart'), 0x8fe36a);
      let bSound;
      bSound = button(this, VIEW_W / 2, 455, 300, 60, muteLabel(), () => { sound.setMuted(!sound.isMuted()); bSound.list[1].setText(muteLabel()); }, 0x7fd4ff);
      const bQuit = button(this, VIEW_W / 2, 530, 300, 60, 'Level select', () => this.leave('select'), 0xff9ac2);
      ui.add([dim, panel, title, bResume, bRestart, bSound, bQuit]);
      this.menu = new Menu([bResume, bRestart, bSound, bQuit]);
      this.pauseUI = ui;
      ui.setAlpha(0);
      this.tweens.add({ targets: ui, alpha: 1, duration: 160 });
    } else if (this.pauseUI) {
      this.pauseUI.destroy(); this.pauseUI = null; this.menu = null;
    }
  }

  resume() {
    this.showPause(false);
    sound.setVolume({ music: 0.55 });
    this.scene.resume('Play');
    this.play.onResume();
  }

  leave(where) {
    this.showPause(false);
    sound.setVolume({ music: 0.55 });
    const id = this.play.levelId;
    this.scene.stop('Play');
    if (where === 'restart') this.scene.start('Play', { level: id });
    else this.scene.start('Select');
  }
}
