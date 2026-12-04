// Shared UI bits: text styles, rounded buttons, simple keyboard/touch menus.
import { input } from '../engine/input.js';
import { sound } from '../game/sound.js';

export const INK = '#2a1630';
export function txt(scene, x, y, str, size = 32, color = '#ffffff', opts = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: opts.font || 'Lilita One', fontSize: `${size}px`, color,
    stroke: opts.stroke ?? INK, strokeThickness: opts.thick ?? Math.round(size * 0.2),
    align: opts.align || 'center', ...(opts.extra || {}),
  }).setOrigin(opts.ox ?? 0.5, opts.oy ?? 0.5).setResolution(2);
}

// A chunky rounded button drawn with Graphics + text.
export function button(scene, x, y, w, h, label, onPick, color = 0xffc93c) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (hot) => {
    g.clear();
    g.fillStyle(0x2a1630, 1); g.fillRoundedRect(-w / 2 - 4, -h / 2 - 2, w + 8, h + 10, h / 2 + 4);
    g.fillStyle(hot ? 0xffffff : color, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0xffffff, hot ? 0.0 : 0.35); g.fillRoundedRect(-w / 2 + 10, -h / 2 + 5, w - 20, h * 0.32, h * 0.16);
  };
  draw(false);
  const t = txt(scene, 0, 1, label, Math.round(h * 0.5), '#2a1630', { stroke: '#ffffff', thick: 0 });
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => { if (c.menu) c.menu.focus(c.idx); });
  c.on('pointerdown', () => { sound.sfx('ui_select'); onPick(); });
  c.setHot = (hot) => { draw(hot); c.setScale(hot ? 1.08 : 1); };
  c.pick = onPick;
  return c;
}

// Up/down (or left/right) keyboard + gamepad navigation over a list of buttons.
export class Menu {
  constructor(buttons, horizontal = false) {
    this.b = buttons; this.i = 0; this.h = horizontal; this.enabled = true;
    buttons.forEach((b, i) => { b.menu = this; b.idx = i; });
    this.focus(0, true);
  }
  focus(i, silent) {
    if (i === this.i && !silent) return;
    this.i = (i + this.b.length) % this.b.length;
    this.b.forEach((b, k) => b.setHot(k === this.i));
    if (!silent) sound.sfx('ui_move');
  }
  update() {
    if (!this.enabled) return;
    const prev = this.h ? 'left' : 'up', next = this.h ? 'right' : 'down';
    if (input.pressed[prev]) this.focus(this.i - 1);
    if (input.pressed[next]) this.focus(this.i + 1);
    if (input.pressed.confirm || input.pressed.attack) { sound.sfx('ui_select'); this.b[this.i].pick(); }
  }
}

export function fmtTime(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60), c = Math.floor((s * 100) % 100);
  return `${m}:${String(r).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

// Best results per level in localStorage
const KEY = 'glimmerwood-save-v1';
export function loadSave() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
export function storeResult(id, r) {
  const s = loadSave();
  const old = s[id] || {};
  s[id] = {
    done: true,
    acorns: Math.max(old.acorns || 0, r.acorns), total: r.total,
    jars: Math.max(old.jars || 0, r.jars), jarsTotal: r.jarsTotal,
    time: old.time ? Math.min(old.time, r.time) : r.time,
    medal: Math.max(old.medal || 0, r.medal || 0),
  };
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ }
  return s[id];
}

// Show 'Loading…' for a frame, then run fn (level building is heavy and blocks a moment).
export function loadingThen(scene, fn) {
  const cam = scene.cameras.main, v = cam.worldView;
  scene.add.rectangle(v.centerX, v.centerY, v.width + 400, v.height + 400, 0x140a28, 1).setDepth(9998);
  txt(scene, v.centerX, v.centerY, 'Loading…', 44, '#ffffff').setDepth(9999);
  cam.resetFX();
  scene.time.delayedCall(60, fn);
}
