// Shared UI: text styles, carved-wood buttons and panels, keyboard/gamepad/touch menus,
// settings and save data. The shared leaderboard client is js/game/board.js.
import { input } from '../engine/input.js';
import { loadProps } from '../art3d/terrain3d.js';
import { loadScenery } from '../art/photos.js';
import { loadMonsters } from '../art3d/things3d.js';
import { sound } from '../game/sound.js';
import { bimg } from '../engine/view.js';
import { plankTex, panelTex } from '../art/menuart.js';
import { nameBoxOpen, skipNameBox } from './namebox.js';

export const INK = '#2a160a';      // dark bark brown used for outlines
export const GOLD = '#ffd98a';
export const CREAM = '#fff0cf';
export const FONT = { display: 'Lilita One', head: 'Bree Serif', body: 'Nunito' };

export function txt(scene, x, y, str, size = 32, color = '#ffffff', opts = {}) {
  const font = opts.font || FONT.display;
  const t = scene.add.text(x, y, str, {
    fontFamily: `"${font}"`, fontSize: `${size}px`, color,
    stroke: opts.stroke ?? INK, strokeThickness: opts.thick ?? (font === FONT.display ? Math.round(size * 0.16) : 0),
    align: opts.align || 'center', ...(opts.extra || {}),
  }).setOrigin(opts.ox ?? 0.5, opts.oy ?? 0.5).setResolution(2);
  if (opts.shadow !== false && (opts.shadow || font !== FONT.display)) t.setShadow(0, 2, 'rgba(20,8,2,0.75)', 4, true, true);
  return t;
}
export const body = (scene, x, y, str, size = 20, color = CREAM, opts = {}) => txt(scene, x, y, str, size, color, { font: FONT.body, ...opts, extra: { fontStyle: opts.weight || '700', ...(opts.extra || {}) } });
export const head = (scene, x, y, str, size = 34, color = GOLD, opts = {}) => txt(scene, x, y, str, size, color, { font: FONT.head, ...opts });

// ------------------------------------------------------------------------------------ settings
const SKEY = 'moya-settings-v1';
const DEFAULTS = { music: 0.55, sfx: 0.85, quality: 'high', muted: false };
let settings = null;
export function getSettings() {
  if (!settings) {
    try { settings = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SKEY)) || {}) }; } catch (e) { settings = { ...DEFAULTS }; }
    if (settings.quality !== 'low') settings.quality = 'high';
  }
  return settings;
}
export function applySettings() {
  const s = getSettings();
  sound.setVolume({ music: s.music, sfx: s.sfx });
  sound.setMuted(!!s.muted);
}
export function saveSettings(patch) {
  Object.assign(getSettings(), patch);
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* private mode */ }
  applySettings();
  return settings;
}

// ------------------------------------------------------------------------------------ buttons
// A carved wooden plank button. opts: { w, h, kind: 'wood'|'gold'|'dark', icon, size }
export function woodButton(scene, x, y, label, onPick, opts = {}) {
  const w = opts.w || 310, h = opts.h || 60, kind = opts.kind || 'wood';
  const c = scene.add.container(x, y);
  const glow = bimg(scene, 0, 4, 'm_glow').setBlendMode('ADD').setAlpha(0);
  glow.setScale(glow.baseScale * (w / 170), glow.baseScale * (h / 46));
  const bg = bimg(scene, 0, 0, plankTex(scene, w, h, kind, false));
  const hotBg = bimg(scene, 0, 0, plankTex(scene, w, h, kind, true)).setAlpha(0);
  const parts = [glow, bg, hotBg];
  let ic = null;
  if (opts.icon) { ic = bimg(scene, -w / 2 + h * 0.66, 0, opts.icon); ic.setScale(ic.baseScale * (h / 62)); parts.push(ic); }
  const t = txt(scene, ic ? h * 0.36 : 0, -1, label, opts.size || Math.round(h * 0.47), kind === 'gold' ? '#fffbe8' : CREAM,
    { stroke: kind === 'gold' ? '#8a3f0e' : INK, thick: Math.max(3, Math.round(h * 0.085)), shadow: true });
  parts.push(t);
  c.add(parts);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
  c.on('pointerdown', () => { if (c.menu && !c.menu.enabled) return; if (c.menu) c.menu.focus(c.idx, true); sound.sfx('ui_select'); c.pick(); });
  c.setHot = (hot) => {
    if (c.hot === hot) return;
    c.hot = hot;
    scene.tweens.killTweensOf([c, hotBg, glow]);
    scene.tweens.add({ targets: c, scale: hot ? 1.07 : 1, duration: 150, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: hotBg, alpha: hot ? 1 : 0, duration: 120 });
    scene.tweens.add({ targets: glow, alpha: hot ? 0.8 : 0, duration: 180 });
    if (ic) {
      scene.tweens.killTweensOf(ic); ic.rotation = 0;
      if (hot) scene.tweens.add({ targets: ic, rotation: { from: -0.28, to: 0.28 }, duration: 240, yoyo: true, repeat: 1, ease: 'Sine.easeInOut', onComplete: () => { ic.rotation = 0; } });
    }
  };
  c.pick = onPick; c.label = t; c.icon = ic; c.hot = false;
  return c;
}
// kept for older call sites
export const button = (scene, x, y, w, h, label, onPick) => woodButton(scene, x, y, label, onPick, { w, h });

// A wooden framed panel centred on (x, y) with an optional title. Returns a container.
export function panel(scene, x, y, w, h, title) {
  const c = scene.add.container(x, y);
  c.add(bimg(scene, 0, 0, panelTex(scene, w, h)));
  if (title) {
    c.add(head(scene, 0, -h / 2 + 52, title, 38, GOLD));
    c.add(scene.add.rectangle(0, -h / 2 + 84, w - 110, 2, 0xffd98a, 0.35));
  }
  c.w = w; c.h = h;
  return c;
}

// A row with a label and a slider. get/set work on 0..1. `host` is the container the row sits in.
export function sliderRow(scene, y, label, get, set, w = 520) {
  const c = scene.add.container(0, y);
  const hl = scene.add.rectangle(0, 0, w + 48, 42, 0xffc23a, 0.13).setVisible(false);
  const lab = body(scene, -w / 2, 0, label, 22, CREAM, { ox: 0 });
  const tw = 230, tx = w / 2 - tw - 64;
  const track = scene.add.graphics();
  const valTxt = body(scene, w / 2, 0, '', 20, GOLD, { ox: 1 });
  const hit = scene.add.rectangle(tx + tw / 2, 0, tw + 36, 42, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
  const draw = () => {
    const v = get();
    track.clear();
    track.fillStyle(0x140a06, 0.9); track.fillRoundedRect(tx - 3, -9, tw + 6, 18, 9);
    track.fillStyle(c.hot ? 0xffc23a : 0xd98a2a, 1); track.fillRoundedRect(tx, -6, Math.max(12, tw * v), 12, 6);
    track.fillStyle(0x2a160a, 1); track.fillCircle(tx + tw * v, 1, 13);
    track.fillStyle(c.hot ? 0xfff3b0 : 0xffe2a8, 1); track.fillCircle(tx + tw * v, 0, 10.5);
    valTxt.setText(`${Math.round(v * 100)}%`);
    lab.setColor(c.hot ? '#ffe9a8' : CREAM);
  };
  const fromPointer = (p) => {
    const m = c.getWorldTransformMatrix();
    set(Math.min(1, Math.max(0, (p.worldX - m.tx - tx) / tw))); draw();
  };
  hit.on('pointerdown', (p) => { if (c.menu) { if (!c.menu.enabled) return; c.menu.focus(c.idx, true); } fromPointer(p); c.drag = true; });
  const onMove = (p) => { if (c.drag && p.isDown) fromPointer(p); };
  const onUp = () => { if (c.drag) { c.drag = false; sound.sfx('ui_move'); } };
  scene.input.on('pointermove', onMove); scene.input.on('pointerup', onUp);
  c.once('destroy', () => { scene.input.off('pointermove', onMove); scene.input.off('pointerup', onUp); });
  c.add([hl, lab, track, valTxt, hit]);
  hit.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
  c.setHot = (hot) => { c.hot = hot; hl.setVisible(hot); draw(); };
  c.adjust = (dir) => { set(Math.min(1, Math.max(0, Math.round((get() + dir * 0.05) * 100) / 100))); draw(); sound.sfx('ui_move'); };
  c.pick = () => {};
  c.hot = false; draw();
  return c;
}

// A row with a label and a value that cycles when picked (or with left/right).
export function choiceRow(scene, y, label, getText, cycle, w = 520) {
  const c = scene.add.container(0, y);
  const hl = scene.add.rectangle(0, 0, w + 48, 42, 0xffc23a, 0.13).setVisible(false);
  const lab = body(scene, -w / 2, 0, label, 22, CREAM, { ox: 0 });
  const val = body(scene, w / 2, 0, '', 22, GOLD, { ox: 1, weight: '800' });
  const hit = scene.add.rectangle(0, 0, w + 20, 42, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
  const draw = () => { val.setText(`‹  ${getText()}  ›`); val.setColor(c.hot ? '#fff3b0' : GOLD); lab.setColor(c.hot ? '#ffe9a8' : CREAM); };
  hit.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
  hit.on('pointerdown', () => { if (c.menu) { if (!c.menu.enabled) return; c.menu.focus(c.idx, true); } c.pick(); });
  c.add([hl, lab, val, hit]);
  c.setHot = (hot) => { c.hot = hot; hl.setVisible(hot); draw(); };
  c.pick = () => { cycle(1); draw(); sound.sfx('ui_select'); };
  c.adjust = (dir) => { cycle(dir); draw(); sound.sfx('ui_move'); };
  c.refresh = draw;
  c.hot = false; draw();
  return c;
}

// A row with a label and a value that opens something when picked (for example the name box).
export function actionRow(scene, y, label, getText, onPick, w = 520) {
  const c = scene.add.container(0, y);
  const hl = scene.add.rectangle(0, 0, w + 48, 42, 0xffc23a, 0.13).setVisible(false);
  const lab = body(scene, -w / 2, 0, label, 22, CREAM, { ox: 0 });
  const val = body(scene, w / 2 - 78, 0, '', 22, GOLD, { ox: 1, weight: '800' });
  const tag = body(scene, w / 2, 0, 'change', 15, '#c9b29a', { ox: 1, weight: '800' });
  const hit = scene.add.rectangle(0, 0, w + 20, 42, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
  const draw = () => { val.setText(getText()); val.setColor(c.hot ? '#fff3b0' : GOLD); lab.setColor(c.hot ? '#ffe9a8' : CREAM); tag.setColor(c.hot ? '#ffe9a8' : '#c9b29a'); };
  hit.on('pointerover', () => { if (c.menu && c.menu.enabled) c.menu.focus(c.idx); });
  hit.on('pointerdown', () => { if (c.menu) { if (!c.menu.enabled) return; c.menu.focus(c.idx, true); } sound.sfx('ui_select'); c.pick(); });
  c.add([hl, lab, val, tag, hit]);
  c.setHot = (hot) => { c.hot = hot; hl.setVisible(hot); draw(); };
  c.pick = () => onPick(draw);
  c.refresh = draw;
  c.hot = false; draw();
  return c;
}

// Up/down (or left/right) keyboard + gamepad navigation over focusable items.
// Items need setHot(bool) and pick(); optional adjust(dir) reacts to left/right in vertical menus.
export class Menu {
  constructor(items, opts = {}) {
    const o = typeof opts === 'boolean' ? { horizontal: opts } : opts;
    this.b = items; this.i = 0; this.h = !!o.horizontal; this.onBack = o.onBack || null;
    this.enabled = true; this.armed = false;
    items.forEach((b, i) => { b.menu = this; b.idx = i; });
    this.focus(o.start || 0, true);
  }
  focus(i, silent) {
    const n = this.b.length;
    const next = ((i % n) + n) % n;
    if (next === this.i && this.b[next].hot) return;
    this.i = next;
    this.b.forEach((b, k) => b.setHot(k === this.i));
    if (!silent) sound.sfx('ui_move');
  }
  // call when this menu becomes the active one, so the key press that opened it is not reused
  activate() { this.enabled = true; this.armed = false; this.b.forEach((b, k) => b.setHot(k === this.i)); }
  deactivate() { this.enabled = false; this.b.forEach((b) => b.setHot(false)); }
  update() {
    if (!this.enabled) return;
    if (nameBoxOpen()) {                                   // the name box has the keyboard; a gamepad can only back out
      this.armed = false;
      if (input.pressed.back || input.pressed.pause) skipNameBox();
      return;
    }
    if (!this.armed) { this.armed = true; return; }
    const prev = this.h ? 'left' : 'up', next = this.h ? 'right' : 'down';
    if (input.pressed[prev]) this.focus(this.i - 1);
    else if (input.pressed[next]) this.focus(this.i + 1);
    const it = this.b[this.i];
    if (!this.h && it.adjust) { if (input.pressed.left) it.adjust(-1); else if (input.pressed.right) it.adjust(1); }
    if (input.pressed.confirm || input.pressed.attack) { if (!it.adjust) sound.sfx('ui_select'); it.pick(); }
    else if (this.onBack && (input.pressed.back || input.pressed.pause)) { sound.sfx('ui_back'); this.onBack(); }
  }
}

export function fmtTime(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60), c = Math.floor((s * 100) % 100);
  return `${m}:${String(r).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

// ------------------------------------------------------------------------------------ save data
const KEY = 'moya-save-v1', OLD_KEY = 'glimmerwood-save-v1';
export function loadSave() {
  try { return JSON.parse(localStorage.getItem(KEY)) || JSON.parse(localStorage.getItem(OLD_KEY)) || {}; } catch (e) { return {}; }
}
export function storeResult(id, r) {
  const s = loadSave();
  const old = s[id] || {};
  s[id] = {
    done: true,
    acorns: Math.max(old.acorns || 0, r.acorns), total: r.total,       // "acorns" = seeds collected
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
  scene.add.rectangle(v.centerX, v.centerY, v.width + 400, v.height + 400, 0x140a22, 1).setDepth(9998);
  head(scene, v.centerX, v.centerY, 'Loading…', 44, GOLD).setDepth(9999);
  cam.resetFX();
  // the scenery props and skeleton models download in the background; wait for them here if needed
  const ready = Promise.race([Promise.all([loadProps(), loadMonsters(), loadScenery()]), new Promise((r) => setTimeout(r, 10000))]);
  ready.then(() => scene.time.delayedCall(60, fn));
}
