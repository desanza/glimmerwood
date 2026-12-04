// The game itself: level, Zip, monsters, pickups, camera, parallax.
import { Level, T } from '../game/level.js';
import { LEVELS } from '../game/levels.js';
import { bakeTerrain } from '../art/terrain.js';
import { bakeTerrain3D } from '../art3d/terrain3d.js';
import { hero3d } from '../art3d/hero3d.js';
import { flush3DSprites } from '../art3d/things3d.js';
import { makeBackdrop } from '../art/backdrops.js';
import { Player, PHYS, DASH } from '../game/player.js';
import { FX } from '../game/fx.js';
import { spawnEntities, updateEnemy, enemyBox, killEnemy, updateMover, restTint } from '../game/entities.js';
import { Camera } from '../engine/camera.js';
import { input } from '../engine/input.js';
import { sound } from '../game/sound.js';
import { HeroSprite } from '../game/herotex.js';
import { Parallax } from './parallax.js';
import { makeKing } from '../art/king.js';
import { view, VIEW_W, VIEW_H, addTex, bake, bimg, bsprite, setCamTopLeft, texMeta } from '../engine/view.js';
import { rectsOverlap, clamp, lerp, ease } from '../engine/util.js';

const SUB = 1 / 120;
const COMBO_TIME = 2.5;      // seconds between hits or pickups before a chain ends
const terrainCache = { id: null, chunks: null };

export class PlayScene extends Phaser.Scene {
  constructor() { super('Play'); }

  init(data) { this.levelId = (data && data.level) || 'sky'; }

  create() {
    const t0 = performance.now();
    flush3DSprites();
    const def = LEVELS[this.levelId];
    this.def = def;
    const level = this.level = new Level(def);
    this.t = 0;
    const cam = this.cameras.main;
    cam.setZoom(view.zoom);
    cam.setBackgroundColor(def.bg || '#6fb2f2');

    // scenery
    const backdrop = makeBackdrop(this, def.theme);
    this.parallax = new Parallax(this, backdrop, level.h - VIEW_H);
    const tT = performance.now();
    // the baked ground of the level in play is kept, so restart / play again is instant
    if (terrainCache.id !== this.levelId) {
      terrainCache.id = this.levelId;
      terrainCache.chunks = bakeTerrain3D(level, def.terrain || def.theme, view.artScale) || bakeTerrain(level, def.terrain || def.theme, view.artScale);
    }
    const chunks = terrainCache.chunks;
    const tU = performance.now();
    // lanterns, candles and treasure glow and flicker
    this.torches = [];
    for (const l of chunks.lights || []) {
      const im = bimg(this, l.x, l.y, l.key).setDepth(11).setBlendMode('ADD');
      this.torches.push({ im, s: im.baseScale * l.s * 1.9, ph: (l.x * 0.37) % 6.28 });
    }
    chunks.forEach((ch, i) => {
      const key = `terrain${i}`;
      addTex(this, key, ch.canvas);
      this.add.image(ch.x, ch.y, key).setOrigin(0, 0).setScale(1 / ch.canvas.s).setDepth(10);
    });
    window.__playProf = { backdrop: Math.round(tT - t0), terrain: Math.round(tU - tT), upload: Math.round(performance.now() - tU) };
    this.makeMotes();
    this.makeAmbient(def, backdrop);
    this.bulbs = [];
    if (def.mode === 'music') this.makeLightStrings(def);

    // things
    this.fx = new FX(this);
    this.E = spawnEntities(this, level);
    const st = level.start;
    this.player = new Player(this, st.x, (st.ty + 1) * T);
    this.spawnPoint = { x: this.player.x, y: this.player.y };
    this.player.swim = def.mode === 'swim';
    this.hero = new HeroSprite(this, 'hero', 40);
    // afterimages for the dash: pale copies of the hero that trail behind her
    this.ghosts = [];
    for (let i = 0; i < 3; i++) this.ghosts.push(this.add.image(0, 0, 'hero').setOrigin(this.hero.img.originX, this.hero.img.originY).setScale(this.hero.img.scaleX).setDepth(39).setTintFill(0x9af4ff).setAlpha(0).setVisible(false));
    this.dashPath = [];
    this.flyers = [];
    this.bolts = [];
    this.orbs = [];       // enemy bolts (Bone Mages, the Bone Captain)
    // a boss, if the level has one: health bar, and the gate stays sealed until it falls
    this.boss = this.E.enemies.find((e) => e.boss) || null;
    if (this.boss) {
      const b = this.boss; b.homeY = b.y;
      this.bossBar = this.add.graphics().setDepth(989).setVisible(false);
      this.bossName = this.add.text(0, 0, b.name, { fontFamily: 'Lilita One', fontSize: '24px', color: '#ffe9c0', stroke: '#24140a', strokeThickness: 6 }).setOrigin(0.5, 0.5).setDepth(989).setResolution(2).setVisible(false);
      this.bossK = -1;
    }
    // what Moya is holding, shown bottom-left
    this.wpnIcon = bimg(this, 0, 0, 'wpn_blade').setDepth(988).setVisible(false);
    this.wpnTxt = this.add.text(0, 0, '', { fontFamily: 'Lilita One', fontSize: '26px', color: '#fff8de', stroke: '#24140a', strokeThickness: 6 }).setOrigin(0, 0.5).setDepth(988).setResolution(2).setVisible(false);
    this.swoosh = bimg(this, 0, 0, 'slash').setDepth(41).setBlendMode('ADD').setVisible(false);
    // light the 3D hero to match the level, and tint baked 3D objects in dim levels
    const MOOD = { sky: [0xffe6c0, 0xd8b8ff, 1, 0xffffff], ruins: [0xffd2a0, 0xffb0c8, 1, 0xffe6d2], festival: [0xb9c6ff, 0xff8ae0, 0.82, 0xb6b4f0], coast: [0xd0f8ff, 0x7fe6ff, 0.95, 0xcfeef6], crypt: [0xffc890, 0x6fe8ff, 0.88, 0xb4b6e6] }[def.theme] || [0xfff0d8, 0xbfe2ff, 1, 0xffffff];
    hero3d.setMood(MOOD[0], MOOD[1], MOOD[2]);
    if (MOOD[3] !== 0xffffff) {
      const E = this.E, tint = (o) => o && o.setTint && o.setTint(MOOD[3]);
      E.enemies.forEach((e) => { e.baseTint = MOOD[3]; tint(e.sprite); }); E.pads.forEach((q) => tint(q.sprite)); E.flags.forEach((q) => tint(q.sprite));
      E.signs.forEach((q) => tint(q.img)); E.blocks.forEach((q) => tint(q.img)); E.crumbles.forEach((q) => tint(q.img)); E.movers.forEach((q) => tint(q.img));
      if (E.goal) tint(E.goal.img);
    }
    // soft contact shadows
    if (!this.textures.exists('shadow')) {
      const sc = bake(64, 24, (g) => { const gr = g.createRadialGradient(32, 12, 0, 32, 12, 32); gr.addColorStop(0, 'rgba(10,6,24,0.6)'); gr.addColorStop(1, 'rgba(10,6,24,0)'); g.save(); g.translate(0, 12); g.scale(1, 0.38); g.translate(0, -12); g.fillStyle = gr; g.fillRect(0, -40, 64, 104); g.restore(); }, 1);
      sc.ox = 32; sc.oy = 12; addTex(this, 'shadow', sc);
    }
    this.heroShadow = bimg(this, 0, 0, 'shadow').setDepth(26);
    for (const e of this.E.enemies) if (!e.flying) e.shadow = bimg(this, e.x, e.y, 'shadow').setDepth(26);
    // camera glow + vignette (high quality only)
    let quality = 'high';
    try { quality = (JSON.parse(localStorage.getItem('moya-settings-v1') || '{}').quality) || 'high'; } catch (e) { /* default */ }
    // colour grade: deeper contrast and richer colour (one cheap full-screen pass; high quality only)
    if (quality !== 'low' && !view.lowFx && cam.postFX && !/[?&]nograde/.test(location.search)) {
      const cm = cam.postFX.addColorMatrix();
      cm.contrast(0.22, true); cm.saturate(0.32, true); cm.brightness(0.97, true);
    }
    // (a full-screen bloom pass blurred the whole picture and cost 10+ fps on laptop graphics,
    //  so glow comes from additive sprites instead; the vignette is one cheap overlay image)
    this.vignette = null;
    if (quality !== 'low') {
      if (!this.textures.exists('vignette')) {
        const vg = bake(320, 180, (g) => { const gr = g.createRadialGradient(160, 86, 70, 160, 90, 200); gr.addColorStop(0, 'rgba(12,6,30,0)'); gr.addColorStop(0.62, 'rgba(12,6,30,0.06)'); gr.addColorStop(1, 'rgba(12,6,30,0.5)'); g.fillStyle = gr; g.fillRect(0, 0, 320, 180); }, 1);
        addTex(this, 'vignette', vg);
      }
      this.vignette = this.add.image(0, 0, 'vignette').setOrigin(0, 0).setDepth(985).setDisplaySize(VIEW_W + 4, VIEW_H + 4);
    }

    // camera
    this.camera = new Camera();
    this.camera.bounds = def.mode === 'swim' ? { x: 0, y: 0, w: level.w, h: level.h } : { x: 0, y: -260, w: level.w, h: level.h + 320 };
    // under water the camera follows Moya all the time (she is never "standing on a platform")
    this.camTarget = def.mode === 'swim' ? Object.create(this.player, { onGround: { get: () => true } }) : this.player;
    this.camera.snapTo(this.player.x, this.player.y);

    this.state = {
      acorns: 0, total: this.E.total + this.E.gems.length * 5 + this.E.enemies.length + this.E.enemies.filter((e) => e.boss).length * 10, jars: 0, jarsTotal: this.E.jars.length,
      time: 0, done: false, chain: 0, lastPick: -9, bump: 0, jarBump: 0, heartBump: 0, toast: null,
      combo: 0, comboT: 0, comboMax: COMBO_TIME, comboBest: 0, comboBonus: null,
    };
    // named sections: the next one to announce is the first that lies ahead of the start
    this.sections = def.sections || [];
    this.sectionIdx = this.sections.findIndex((q) => q[0] * T > this.player.x + 4 * T);
    if (this.sectionIdx < 0) this.sectionIdx = this.sections.length;
    this.hitstopT = 0;
    this.respawning = false;
    this.deathT = -1;
    this.glideFxT = 0;

    this.mx = null;
    this.cues = [];
    this.chase = null;
    if (def.mode === 'chase') {
      makeKing(this);
      const king = bsprite(this, 0, 0, 'king').setDepth(800);
      king.setScale(king.baseScale * 1.5);
      this.chase = { x: 0, speed: def.chaseSpeed || 300, delay: 1.6, king, debrisT: 0, rumbleT: 0 };
      this.time.delayedCall(350, () => { sound.sfx('roar'); this.camera.shake(0.6); this.toast('RUN!', true); });
    }
    if (def.mode === 'music') {
      const info = sound.musicInfo(def.music);
      const bpm = (info && info.bpm) || 120;
      const lead = 8; // two bars of count-in the first time, so the tip can be read
      this.mx = { x0: st.x, ppb: def.tilesPerBeat * T, bps: bpm / 60, b0: def.songStart, hold: def.songStart, clock: def.songStart - lead, beat: def.songStart - lead, count: null, pulse: 0 };
      this.spawnPoint = { x: st.x, y: this.player.y, beat: def.songStart };
      sound.playMusic(def.music, { fromBeat: def.songStart - lead, fadeIn: 0 });
      this.makeCues(def);
    } else sound.playMusic(def.music || 'forest');
    this.water = null;
    if (def.theme === 'coast') {
      if (!this.textures.exists('watertint')) {
        const wt = bake(64, 90, (g) => { const gr = g.createLinearGradient(0, 0, 0, 90); gr.addColorStop(0, 'rgba(120,236,236,0.10)'); gr.addColorStop(0.5, 'rgba(30,150,200,0.16)'); gr.addColorStop(1, 'rgba(8,50,110,0.34)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 90); }, 1);
        addTex(this, 'watertint', wt);
      }
      this.water = this.add.image(0, 0, 'watertint').setOrigin(0, 0).setDepth(980).setDisplaySize(VIEW_W + 4, VIEW_H + 4);
    }
    this.scene.launch('HUD', { play: this });
    this.scene.bringToTop('HUD');
    cam.fadeIn(450, 20, 10, 40);
    document.body.classList.add('in-game');
    this.events.once('shutdown', () => { sound.loop('glide', false); sound.loop('wallslide', false); document.body.classList.remove('in-game'); });
    this.applyCamera(0);
    window.__playCreateMs = Math.round(performance.now() - t0);   // handy when tuning load time
  }

  // one sagging string of 8 bulbs per bar; bulbs light up in turn with the beat.
  // The string, pole and bulbs are baked into one texture; only the glows are live sprites.
  makeLightStrings(def) {
    const level = this.level;
    const barW = def.tilesPerBeat * 4 * T, x0 = level.start.x, top = 150;
    const cols = ['#ffd84a', '#ff6fb0', '#7fe0ff', '#9cff7a'];
    const tints = [0xffd84a, 0xff6fb0, 0x7fe0ff, 0x9cff7a];
    const pts = [];
    for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8; pts.push({ x: u * barW, y: 2 * (1 - u) * u * 90 }); }
    const c = bake(barW + 16, 640, (g) => {
      g.translate(8, 10);
      g.fillStyle = '#3a2440'; g.fillRect(-4, -6, 8, 630);
      g.strokeStyle = '#2a1630'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(barW / 2, 90, barW, 0); g.stroke();
      pts.forEach((pt, i) => {
        g.fillStyle = cols[i % 4]; g.strokeStyle = '#2a1630'; g.lineWidth = 2;
        g.beginPath(); g.arc(pt.x, pt.y + 8, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
      });
    }, Math.min(view.artScale, 1.25));
    c.ox = 8; c.oy = 10;
    addTex(this, 'lightstring', c);
    this.bulbBars = [];
    for (let bar = -1; bar < 34; bar++) {
      const xa = x0 + bar * barW;
      if (xa + barW < 0 || xa > level.w) continue;
      bimg(this, xa, top, 'lightstring').setDepth(-6);
      const glows = pts.map((pt, i) => bimg(this, xa + pt.x, top + pt.y + 10, 'glowWhite').setDepth(-5).setBlendMode('ADD').setTint(tints[i % 4]).setVisible(false));
      this.bulbBars.push({ x: xa, w: barW, glows });
    }
    this.bulbs = this.bulbBars;
  }

  // drifting leaves in front, a few birds far away (sky levels)
  makeAmbient(def, backdrop) {
    const key = (backdrop.leaves && backdrop.leaves[0]) || 'leafGreen';
    const k = 1 / texMeta(key).s;
    if (def.theme === 'coast') {
      this.leafEm = this.add.particles(0, 0, 'ring', {
        x: { min: 0, max: VIEW_W }, y: VIEW_H + 20, lifespan: 6500, speedX: { min: -18, max: 18 }, speedY: { min: -150, max: -70 },
        scale: { start: k * 0.1, end: k * 0.3 }, alpha: { start: 0.75, end: 0 }, frequency: view.lowFx ? 420 : 200, quantity: 1,
      }).setDepth(72);
      this.birds = [];
      return;
    }
    this.leafEm = this.add.particles(0, 0, key, {
      x: { min: 100, max: VIEW_W + 500 }, y: -30, lifespan: 7500,
      speedX: { min: -120, max: -50 }, speedY: { min: 60, max: 120 },
      rotate: { start: 0, end: 540 }, scale: { start: k * 1.1, end: k * 0.9 }, alpha: { start: 0.95, end: 0.7 },
      frequency: view.lowFx ? 1100 : 520, quantity: 1,
    }).setDepth(72);
    this.birds = [];
    if (def.theme === 'sky') {
      for (let i = 0; i < 5; i++) {
        const im = bimg(this, 0, 0, 'bird').setDepth(-80).setAlpha(0.8);
        this.birds.push({ im, x: Math.random() * (VIEW_W + 200), y: 90 + Math.random() * 190, sp: 26 + Math.random() * 22, ph: Math.random() * 6, s: 0.55 + Math.random() * 0.6 });
      }
    }
  }

  makeMotes() {
    this.motes = [];
    const n = view.lowFx ? 14 : 28;
    for (let i = 0; i < n; i++) {
      const im = bimg(this, 0, 0, i % 3 ? 'glowGold' : 'glowWhite').setDepth(i % 2 ? 60 : -50).setBlendMode('ADD');
      const sc = im.baseScale * (0.25 + Math.random() * 0.45);
      im.setScale(sc);
      this.motes.push({ im, x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, p: i % 2 ? 1.15 : 0.6, ph: Math.random() * 6, sp: 8 + Math.random() * 16 });
    }
  }

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    this.t += dt;
    const p = this.player, S = this.state;

    if (input.pressed.pause && !S.done && !p.dead) { this.pauseGame(); return; }

    if (this.mx) {
      this.musicClock(dt);
      if (this.mx.freezeUntil != null) {
        if (this.mx.beat < this.mx.freezeUntil) { this.applyCamera(0); return; }
        this.mx.freezeUntil = null;
      }
    }
    if (this.mx) this.hitstopT = 0;
    if (this.hitstopT > 0) { this.hitstopT -= dt; this.applyCamera(dt); return; }

    p.control();
    if (this.chase && view.isTouch) p.sprint = true; // no sprint button on phones
    if (this.mx) this.musicPre();
    let left = dt;
    while (left > 1e-6) {
      const h = left < SUB * 1.5 ? left : SUB;     // the last step absorbs the remainder (never a tiny one)
      left -= h;
      for (const m of this.E.movers) updateMover(m, h);
      p.step(h, this.level);
    }
    for (const m of this.E.movers) { m.solid.dx = 0; m.solid.dy = 0; }
    if (this.mx) this.musicPost();

    if (!S.done && !p.dead) S.time += dt;
    this.updateThings(dt);
    if (S.combo > 0) {                    // a chain ends when time runs out; getting hurt throws it away
      if (p.hurtT > 0 || p.dead) this.endCombo(false);
      else if (!S.done) { S.comboT -= dt; if (S.comboT <= 0) this.endCombo(); }
    }
    p.animate(dt);
    this.hero.draw(p.pose(), p.x, p.y);
    this.hero.img.setAlpha(p.invuln > 0 && !p.dead ? (Math.floor(this.t * 20) % 2 ? 0.35 : 1) : 1);

    // dash afterimages
    if (p.dashT >= 0) {
      this.dashPath.push(p.x, p.y);
      if (this.dashPath.length > 16) this.dashPath.splice(0, 2);
      this.fx.dashTrail(p.x - p.dashDir * 14, p.y - 26);
      this.ghosts.forEach((gh, i) => {
        const j = this.dashPath.length - 2 - (i + 1) * 4;
        if (j < 0) { gh.setVisible(false); return; }
        gh.setVisible(true).setPosition(this.dashPath[j], this.dashPath[j + 1]).setAlpha(0.5 - i * 0.13);
      });
    } else if (this.dashPath.length) {
      let any = false;
      for (const gh of this.ghosts) { if (!gh.visible) continue; gh.setAlpha(gh.alpha - dt * 3.2); if (gh.alpha <= 0.02) gh.setVisible(false); else any = true; }
      if (!any) this.dashPath.length = 0;
    }

    // contact shadow on the ground below Moya
    const gy = this.groundBelow(p.x, p.y);
    if (gy === null || p.dead) this.heroShadow.setVisible(false);
    else {
      const k = clamp(1 - (gy - p.y) / 260, 0.2, 1);
      this.heroShadow.setVisible(true).setPosition(p.x, gy + 1).setScale(this.heroShadow.baseScale * (0.55 + 0.6 * k), this.heroShadow.baseScale * k).setAlpha(0.35 + 0.5 * k);
    }

    // glide sparkles
    if (p.gliding) {
      this.glideFxT -= dt;
      if (this.glideFxT <= 0) { this.glideFxT = 0.035; this.fx.glideTrail(p.x - p.facing * 18, p.y - 30); }
    }

    if (this.chase) this.chaseUpdate(dt);
    // music can change at set points of a level: def.musicAt = [[tileX, songId], ...] (left to right)
    if (this.def.musicAt && !this.mx && !S.done) {
      let want = this.def.music || 'forest';
      for (const [tx, id] of this.def.musicAt) if (p.x >= tx * T) want = id;
      if (want !== this.songNow) { this.songNow = want; if (sound.currentMusic() !== want) sound.playMusic(want); }
    }
    if (this.def.theme === 'sky') {      // the odd bird call in the daytime world
      this.birdT = (this.birdT ?? 4) - dt;
      if (this.birdT <= 0) { this.birdT = 4 + Math.random() * 7; sound.sfx('bird', { pitch: -3 + Math.random() * 8, pan: Math.random() * 1.6 - 0.8, vol: 0.45 }); }
    }
    // announce a section when Moya walks into it
    if (this.sectionIdx < this.sections.length && p.x >= this.sections[this.sectionIdx][0] * T && !p.dead) {
      S.section = { name: this.sections[this.sectionIdx][1], n: this.sectionIdx + 2, of: this.sections.length + 1 };
      this.sectionIdx++;
    }
    this.checkFalls(dt);
    this.applyCamera(dt);
  }

  // ------------------------------------------------------------------ chase level
  chaseUpdate(dt) {
    const C = this.chase, p = this.player, S = this.state;
    if (C.delay > 0) C.delay -= dt;
    else if (!S.done && !p.dead) { const f = this.def.chaseFast; C.x += (f && C.x > f[0] * T ? f[1] : C.speed) * dt; }
    C.x = Math.min(Math.max(C.x, p.x - VIEW_W * 0.62), this.level.w - VIEW_W);
    const cy = this.camera.y;
    const k = C.king;
    k.x = C.x + 40 + Math.sin(this.t * 3.1) * 14;
    k.y = cy + VIEW_H + 70 + Math.sin(this.t * 6.2) * 8 + (S.done ? (this.t - C.doneT) * 300 : 0);
    k.setFrame(Math.floor(this.t * 3.2) % 2);
    k.rotation = Math.sin(this.t * 3.1) * 0.05;
    if (!S.done && !p.dead) {
      C.rumbleT -= dt;
      if (C.rumbleT <= 0) { C.rumbleT = 0.45; this.camera.shake(0.08); }
      C.debrisT -= dt;
      if (C.debrisT <= 0) { C.debrisT = 0.18; this.fx.rocks.explode(1, C.x + 200 + Math.random() * (VIEW_W - 200), cy + 30); }
      if (p.x < C.x + 230) {
        // caught!
        sound.sfx('roar');
        this.camera.shake(0.8);
        p.hearts = 0;
        p.die();
      }
    }
  }

  // y of the first surface under (x, y), or null over a pit
  groundBelow(x, y) {
    const L = this.level, tx = Math.floor(x / T);
    let best = null;
    for (let ty = Math.max(0, Math.floor((y - 1) / T)); ty < L.rows; ty++) if (L.isSolid(tx, ty) || L.isOneWay(tx, ty)) { best = ty * T; if (best >= y - 2) break; best = null; }
    for (const s of L.solids) if (s.active && x > s.x && x < s.x + s.w && s.y >= y - 2 && (best === null || s.y < best)) best = s.y;
    return best;
  }

  applyCamera(dt) {
    const p = this.player, c = this.camera;
    if (dt > 0) c.update(dt, this.camTarget || p);
    if (this.chase) { c.x = this.chase.x; c.clampToBounds(); }
    const cx = c.viewX(view.zoom), cy = c.viewY(view.zoom);
    setCamTopLeft(this.cameras.main, cx, cy);
    this.parallax.update(cx, cy, this.t);
    for (const m of this.motes) {
      m.x -= m.sp * dt * 0.3; m.y -= m.sp * dt;
      const sx = (((m.x - cx * (m.p - 1)) % VIEW_W) + VIEW_W) % VIEW_W;
      const sy = (((m.y - cy * (m.p - 1) * 0.5) % VIEW_H) + VIEW_H) % VIEW_H;
      m.im.setPosition(cx + sx + Math.sin(this.t * 1.3 + m.ph) * 12, cy + sy);
      m.im.setAlpha(0.35 + 0.35 * Math.sin(this.t * 2 + m.ph));
    }
    if (this.leafEm) this.leafEm.setPosition(cx, cy);
    if (this.vignette) this.vignette.setPosition(cx - 2, cy - 2);
    if (this.water) this.water.setPosition(cx - 2, cy - 2);
    if (this.boss) {
      const b = this.boss, show = !!b.awake && b.alive;
      this.bossBar.setVisible(show); this.bossName.setVisible(show);
      if (show) {
        const w = 440, k = Math.max(0, b.hp / b.maxHp);
        this.bossBar.setPosition(cx + (VIEW_W - w) / 2, cy + 96); this.bossName.setPosition(cx + VIEW_W / 2, cy + 76);
        if (k !== this.bossK) {
          this.bossK = k;
          const g = this.bossBar; g.clear();
          g.fillStyle(0x140a1e, 0.88); g.fillRoundedRect(-5, -5, w + 10, 24, 10);
          g.fillStyle(0x4a1830, 1); g.fillRoundedRect(0, 0, w, 14, 6);
          if (k > 0) { g.fillStyle(k > 0.5 ? 0xff4f66 : 0xff9a3a, 1); g.fillRoundedRect(0, 0, Math.max(12, w * k), 14, 6); g.fillStyle(0xffffff, 0.3); g.fillRoundedRect(3, 2, Math.max(6, w * k - 6), 4, 2); }
        }
      }
    }
    if (this.wpnIcon) {
      const wpn = this.player.weapon, show = wpn !== 'none';
      this.wpnIcon.setVisible(show); this.wpnTxt.setVisible(show && wpn === 'bow');
      if (show) {
        const key = wpn === 'blade' ? 'wpn_blade' : 'wpn_bow';
        if (this.wpnIcon.texture.key !== key) this.wpnIcon.setTexture(key);
        this.wpnIcon.setPosition(cx + 60, cy + 150).setScale(this.wpnIcon.baseScale * 0.85);
        this.wpnTxt.setPosition(cx + 88, cy + 152).setText(`× ${this.player.ammo}`);
      }
    }
    for (const b of this.birds) {
      b.x -= b.sp * dt;
      const sx = (((b.x - cx * 0.08) % (VIEW_W + 200)) + VIEW_W + 200) % (VIEW_W + 200) - 100;
      b.im.setPosition(cx + sx, cy + b.y + Math.sin(this.t * 0.8 + b.ph) * 10);
      b.im.setScale(b.im.baseScale * b.s, b.im.baseScale * b.s * (0.55 + 0.45 * Math.sin(this.t * 7 + b.ph)));
    }
    // things that live in screen space: flying pickups heading to the HUD
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t += dt / 0.45;
      const k = ease.inCubic(Math.min(1, f.t));
      f.im.setPosition(lerp(f.x, cx + 150, k), lerp(f.y, cy + 58, k) - Math.sin(Math.min(1, f.t) * Math.PI) * 60);
      f.im.setScale(f.im.baseScale * (1 + 0.4 * Math.sin(Math.min(1, f.t) * Math.PI)));
      if (f.t >= 1) { f.im.destroy(); this.flyers.splice(i, 1); this.state.bump = 1; }
    }
  }

  // ------------------------------------------------------------------ music level
  // markers that show where to jump (arrow), punch (star) and hold to glide
  makeCues(def) {
    const M = this.mx, gy = this.player.y;
    for (const c of def.cues || []) {
      if (c.type === 'pad') continue;
      const x = M.x0 + c.beat * M.ppb;
      const y = c.type === 'glide' ? gy - c.h - 40 : gy - 78;
      const im = bimg(this, x, y, `cue_${c.type}`).setDepth(29);
      this.cues.push({ x, y, im, beat: c.beat, passed: false });
    }
  }

  // advance the beat clock (audio clock when the song is playing, own clock otherwise)
  musicClock(dt) {
    const M = this.mx;
    const b = sound.musicBeat();
    if (sound.currentMusic() === this.def.music && b >= 0) {
      if (Math.abs(b - M.clock) > 0.75 && this.t - (M.resyncT || -9) > 0.5) {
        M.resyncT = this.t; // audio started late (e.g. unlocked mid-level): move the song to our beat
        sound.playMusic(this.def.music, { fromBeat: M.clock, fadeIn: 0 });
      } else M.clock = b;
    } else M.clock += dt * M.bps;
    M.beat = M.clock;
    M.pulse = Math.pow(1 - (((M.beat % 1) + 1) % 1), 3);
    const target = M.freezeUntil != null ? M.freezeUntil : M.hold;
    if (M.beat < target) {
      const n = Math.ceil(target - M.beat - 1e-3);
      if (n !== M.count && n <= 3 && n >= 1) { M.count = n; this.toast(String(n), true); sound.sfx('ui_move'); }
    } else if (M.count !== 0 && M.count !== null) { M.count = 0; this.toast('GO!', true); }
  }

  musicPre() {
    const M = this.mx, p = this.player;
    const running = M.beat >= M.hold && !p.dead && !p.won && !this.state.done;
    p.autoRun = running ? M.ppb * M.bps : 0;
    p.moveX = running ? 1 : 0;
    p.sprint = false;
  }

  onResume() {
    const M = this.mx;
    if (!M || M.pausedAt == null) return;
    // replay one bar before the pause point while everything stays frozen, then carry on
    M.freezeUntil = M.pausedAt; M.clock = M.pausedAt - 4; M.beat = M.clock; M.count = null;
    sound.playMusic(this.def.music, { fromBeat: M.pausedAt - 4, fadeIn: 0 });
    M.pausedAt = null;
  }

  musicPost() {
    const M = this.mx, p = this.player;
    if (!p.autoRun || this.respawning) return;
    const tx = M.x0 + (M.beat - M.b0) * M.ppb;
    if (Math.abs(tx - p.x) < 0.5) return;
    if (this.level.boxFree(tx, p.y, p.w, p.h)) p.x = tx;
    else this.crash();
  }

  crash() {
    const p = this.player;
    if (p.dead || this.respawning) return;
    this.camera.shake(0.6);
    this.fx.hit(p.x + 14, p.y - 24);
    p.hearts -= 1;
    if (p.hearts <= 0) p.die();
    else { sound.sfx('hurt'); this.respawn(false); }
  }

  // ------------------------------------------------------------------ interactions
  updateThings(dt) {
    const p = this.player, E = this.E, S = this.state, t = this.t;
    const pb = p.box();
    const pk = p.punchBox();
    const alive = !p.dead && !S.done && !this.respawning;
    const near = (x, y, rx, ry) => Math.abs(x - p.x) < rx && y > pb.y - ry && y < p.y + ry;

    // flickering lights (only those in view)
    if (this.torches.length) {
      const vx = this.camera.x;
      for (const q of this.torches) {
        const vis = q.im.x > vx - 160 && q.im.x < vx + VIEW_W + 160;
        if (q.im.visible !== vis) q.im.setVisible(vis);
        if (!vis) continue;
        q.im.setAlpha(0.62 + 0.2 * Math.sin(t * 9 + q.ph) + 0.1 * Math.sin(t * 23 + q.ph * 2));
        q.im.setScale(q.s * (0.94 + 0.08 * Math.sin(t * 7 + q.ph)));
      }
    }

    // weapon pickups
    for (const w of E.weapons) {
      if (w.taken) continue;
      w.img.y = w.y + Math.sin(t * 2.6 + w.phase) * 6; w.img.rotation = Math.sin(t * 1.8 + w.phase) * 0.18;
      w.glow.setPosition(w.x, w.img.y).setAlpha(0.55 + 0.3 * Math.sin(t * 5));
      if (alive && near(w.x, w.y, 40, 36)) {
        w.taken = true; p.equip(w.kind);
        sound.sfx('weapon'); sound.sfx('glimmer_big', { vol: 0.7 });
        this.fx.bigCollect(w.x, w.y); this.fx.burst(w.x, w.y, false);
        this.toast(w.kind === 'blade' ? (view.isTouch ? 'Blade!  Tap the fist to slash' : 'Blade!  Press X to slash') : `Crossbow!  ${p.ammo} bolts`);
        this.tweens.add({ targets: [w.img, w.glow], alpha: 0, scale: w.img.baseScale * 2, duration: 300, onComplete: () => { w.img.destroy(); w.glow.destroy(); } });
      }
    }
    this.updateBolts(dt);
    this.updateOrbs(dt, alive, pb, pk);
    // blade arc
    const slashing = p.punchKind === 'blade' && p.punchT > 0.04 && p.punchT < 0.26 && !p.dead;
    this.swoosh.setVisible(slashing);
    if (slashing) {
      const k = (p.punchT - 0.04) / 0.22;
      this.swoosh.setPosition(p.x + p.facing * 34, p.y - 36).setFlipX(p.facing < 0).setAlpha(Math.sin(k * Math.PI) * 0.95);
      this.swoosh.setScale(this.swoosh.baseScale * (0.9 + k * 0.5)); this.swoosh.rotation = p.facing * (-0.9 + k * 1.7) * (p.punchUp ? -1.6 : 1);
    }

    // acorns
    for (const a of E.acorns) {
      if (a.taken) continue;
      a.img.y = a.y + Math.sin(t * 3 + a.phase) * 4;
      a.img.rotation = Math.sin(t * 2 + a.phase) * 0.12;
      if (this.mx) a.img.setScale(a.img.baseScale * (1 + 0.28 * this.mx.pulse));
      if (alive && near(a.x, a.y, 32, 22)) this.pickAcorn(a, 1);
    }
    for (const g of E.gems) {
      if (g.taken) continue;
      g.img.y = g.y + Math.sin(t * 2.4 + g.phase) * 6;
      g.img.setScale(g.img.baseScale * (1 + Math.sin(t * 5) * 0.06));
      if (alive && near(g.x, g.y, 36, 26)) this.pickAcorn(g, 5);
    }
    for (const h of E.hearts) {
      if (h.taken) continue;
      h.img.y = h.y + Math.sin(t * 3 + h.phase) * 5;
      h.img.setScale(h.img.baseScale * (1 + Math.max(0, Math.sin(t * 6)) * 0.12));
      if (alive && near(h.x, h.y, 32, 24)) {
        h.taken = true;
        p.hearts = Math.min(p.maxHearts, p.hearts + 1);
        S.heartBump = 1;
        sound.sfx('heart');
        this.fx.bigCollect(h.x, h.y);
        this.tweens.add({ targets: h.img, y: h.y - 50, alpha: 0, scale: h.img.baseScale * 1.8, duration: 380, onComplete: () => h.img.destroy() });
      }
    }

    // jars (hang + break)
    for (const j of E.jars) {
      if (j.broken) continue;
      j.img.rotation = Math.sin(t * 1.6 + j.phase) * 0.07;
      const jb = { x: j.x - 26, y: j.y + 4, w: 52, h: 70 };
      if (alive && (pk && rectsOverlap(pk, jb) || (p.pounding && rectsOverlap(pb, jb)))) this.breakJar(j);
    }

    // enemies
    for (const e of E.enemies) {
      if (e.gone) continue;
      if (e.mage && e.alive) {
        // a mage needs a clear line to the player, who must be roughly level with it
        const ey = e.y - 40, py = p.y - 26, dx = p.x - e.x;
        let see = alive && Math.abs(dx) < 580 && Math.abs(dx) > 30 && Math.abs(py - ey) < 150;
        if (see) for (let k = 1; k < 8 && see; k++) see = !this.level.wallAt(e.x + (dx * k) / 8, ey + ((py - ey) * k) / 8);
        e.sees = see; e.targetX = p.x;
      } else if (e.bones && !e.boss && e.alive) {
        // skeletons only give chase across unbroken floor: never waiting at the lip of a jump
        let see = alive && p.onGround && Math.abs(p.y - e.y) < 30 && Math.abs(p.x - e.x) < 330;
        if (see) for (let x = Math.min(p.x, e.x) + 24; x < Math.max(p.x, e.x) && see; x += 40) see = this.level.groundAt(x, e.y) && !this.level.wallAt(x, e.y - 24);
        if (see) { e.targetX = p.x; e.seenT = t; } else if (!(t - (e.seenT || -9) < 0.5)) e.targetX = undefined;
      }
      if (e.boss && e.alive) {
        e.targetX = p.x;
        if (!e.awake && alive && Math.abs(p.x - e.x) < 560) { e.awake = true; this.bossEngage(e); }
      }
      updateEnemy(e, dt, this.level);
      if (e.slam) { e.slam = false; this.bossSlam(e, alive); }
      if (e.casting) { e.casting = false; sound.sfx('cast', { vol: 0.8 }); this.fx.pink.explode(6, e.x + e.faceDir * 14, e.y - 58); }
      if (e.fire) { e.fire = false; if (e.alive && alive) this.castOrb(e); }
      if (e.shadow) { if (e.alive) e.shadow.setPosition(e.x, e.y + 1); else if (e.shadow.visible) e.shadow.setVisible(false); }
      if (this.mx && e.alive) {
        const k = this.mx.pulse;
        e.sprite.setScale(e.sprite.baseScale * (1 + 0.1 * k), e.sprite.baseScale * (1 - 0.12 * k + 0.06));
        e.sprite.setFlipX(true);
      }
      if (!e.alive || !alive) continue;
      const eb = enemyBox(e);
      if (p.dashT >= 0 && rectsOverlap(pb, eb)) {          // dashing through a monster hits it and leaves Moya unharmed
        if (!p.dashHits.has(e)) { p.dashHits.add(e); this.hitEnemy(e, 'dash', p.dashDir, 1); }
        continue;
      }
      if (pk && rectsOverlap(pk, eb)) {
        if (!p.punchHits.has(e)) { p.punchHits.add(e); this.hitEnemy(e, p.punchKind === 'blade' ? 'blade' : 'punch', p.facing, p.attackDamage); }
        continue;
      }
      if (e.hitT > 0) continue;            // staggered monsters can't hurt you
      if (rectsOverlap(pb, eb)) {
        const prevFeet = p.y - p.vy * dt - 2;
        if (p.pounding) this.hitEnemy(e, 'pound', p.facing, 2);
        else if (p.vy > 0 && prevFeet <= eb.y + 14 && !e.spiky) {
          this.hitEnemy(e, 'stomp', p.facing, 1);
          p.launch(p.swim ? 300 : input.down.jump ? PHYS.stompHold : PHYS.stomp);
        } else if (p.hurt(e.x)) { this.camera.shake(0.45); this.fx.hit(p.x, p.y - 24); this.hitstopT = 0.06; }
      }
    }
    E.enemies = E.enemies.filter((e) => !e.gone);

    // bounce pads
    for (const pd of E.pads) {
      if (pd.t > 0) { pd.t -= dt; if (pd.t <= 0) pd.sprite.setFrame(0); }
      pd.glow.setAlpha(0.55 + 0.25 * Math.sin(t * 4 + pd.x) + (pd.t > 0 ? 0.4 : 0));
      const onPad = this.mx ? (p.x >= pd.x - 8 && p.x < pd.x + 40) : Math.abs(p.x - pd.x) < 38;
      if (alive && p.vy >= 0 && onPad && p.y >= pd.y - 34 && p.y <= pd.y + 6) {
        p.launch(this.def.padV || PHYS.pad);
        p.y = Math.min(p.y, pd.y - 30);
        pd.t = 0.3; pd.sprite.setFrame(1);
        pd.sprite.setScale(pd.sprite.baseScale * 1.15, pd.sprite.baseScale * 0.7);
        this.tweens.add({ targets: pd.sprite, scaleX: pd.sprite.baseScale, scaleY: pd.sprite.baseScale, duration: 420, ease: 'Elastic.easeOut' });
        sound.sfx('bounce');
        this.fx.bounce(pd.x, pd.y - 20);
        this.camera.shake(0.12);
      }
    }

    // checkpoints
    for (const f of E.flags) {
      if (f.on || !alive) continue;
      if (p.x > f.x - 24 && Math.abs(p.y - f.y) < 220) {
        f.on = true; f.sprite.setFrame(1);
        this.spawnPoint = this.mx
          ? { x: f.x, y: f.y, beat: Math.round(this.mx.b0 + (f.x - this.mx.x0) / this.mx.ppb) }
          : { x: f.x + 30, y: f.y };
        sound.sfx('checkpoint');
        this.fx.checkpoint(f.x + 10, f.y - 90);
        this.toast('Checkpoint!');
      }
    }

    // signs
    for (const s of E.signs) {
      // (not during the level's opening banner, which sits in the same spot)
      const show = this.t > 4.3 && Math.abs(p.x - s.x) < 140 && Math.abs(p.y - s.y) < 190 ? 1 : 0;
      s.shown += (show - s.shown) * Math.min(1, dt * 10);
      s.label.setAlpha(s.shown);
      s.label.y = s.y - 138 - s.label.boardH / 2 - s.shown * 14;
      s.label.setScale(0.85 + 0.15 * s.shown);
      s.icon.setAlpha(1 - s.shown);
      s.icon.y = s.y - 79 + Math.sin(t * 4) * 3;
    }

    // breakables (punch)
    for (const bl of E.blocks) {
      if (bl.broken || !pk) continue;
      if (rectsOverlap(pk, { x: bl.x, y: bl.y, w: T, h: T })) this.breakBlock(bl);
    }

    // crumbling stones
    for (const c of E.crumbles) {
      if (c.state === 'idle') {
        if (p.onGround && p.ground === c.solid) { c.state = 'shake'; c.t = 0; sound.sfx('crumble', { vol: 0.35 }); }
      } else if (c.state === 'shake') {
        c.t += dt;
        c.img.x = c.x + Math.sin(c.t * 70) * 2.5;
        if (c.t > 0.45) { c.state = 'fall'; c.t = 0; c.solid.active = false; this.fx.crumble(c.x + 24, c.y + 12); sound.sfx('crumble'); }
      } else if (c.state === 'fall') {
        c.t += dt;
        c.img.y = c.y + c.t * c.t * 900;
        c.img.setAlpha(Math.max(0, 1 - c.t * 1.2));
        if (c.t > 3 && !rectsOverlap(pb, { x: c.x, y: c.y, w: T, h: 24 })) {
          c.state = 'idle'; c.solid.active = true; c.img.setPosition(c.x, c.y).setAlpha(0);
          this.tweens.add({ targets: c.img, alpha: 1, duration: 300 });
        }
      }
    }

    // cue markers bob with the beat and pop when Zip reaches them
    if (this.mx) {
      const k = this.mx.pulse;
      for (const c of this.cues) {
        if (c.passed) { if (p.x < c.x - 200) { c.passed = false; this.tweens.killTweensOf(c.im); c.im.setAlpha(1); } continue; }
        c.im.setScale(c.im.baseScale * (1 + 0.16 * k));
        c.im.y = c.y - 6 * k;
        if (p.x >= c.x - 6) {
          c.passed = true;
          this.tweens.add({ targets: c.im, alpha: 0, scale: c.im.baseScale * 1.9, duration: 220 });
        }
      }
    }

    // light strings: the bulb for the current beat flashes
    if (this.mx && this.bulbs.length) {
      const M = this.mx, cur = ((Math.floor(M.beat) % 4) + 4) % 4, k = M.pulse, cx = this.camera.x;
      for (const bar of this.bulbBars) {
        const vis = bar.x + bar.w > cx - 80 && bar.x < cx + VIEW_W + 80;
        for (let i = 0; i < 8; i++) {
          const gl = bar.glows[i];
          if (gl.visible !== vis) gl.setVisible(vis);
          if (!vis) continue;
          const on = i % 4 === cur;
          gl.setAlpha(on ? 0.35 + 0.6 * k : 0.12);
          gl.setScale(gl.baseScale * (on ? 1 + 0.7 * k : 0.7));
        }
      }
    }

    // waterfalls
    for (const w of E.waterfalls) {
      w.ts.tilePositionY -= dt * 520 * view.artScale;
      w.mist.setAlpha(0.55 + Math.sin(t * 3 + w.ts.x) * 0.15);
    }

    // thorns
    if (alive && this.level.touchesThorns(p)) {
      if (p.hurt(p.x + p.facing * 10)) { this.camera.shake(0.4); this.fx.hit(p.x, p.y - 10); }
      p.vy = -760; p.onGround = false; p.ground = null;
    }

    // goal
    const G = E.goal;
    if (G) {
      const sealed = !!(this.boss && this.boss.alive);
      G.glow.setAlpha(sealed ? 0.16 : 0.45 + Math.sin(t * 2.5) * 0.2);
      if (G.sealed !== sealed) { G.sealed = sealed; G.img.setTint(sealed ? 0x6a5a86 : 0xffffff); G.glow.setTint(sealed ? 0xff6a6a : 0xffffff); }
      if (alive && !G.reached && p.x > G.x - 40 && Math.abs(p.y - G.y) < 300) {
        if (!sealed) this.finish();
        else if (!(this.sealToastT > t)) { this.sealToastT = t + 3; this.toast('The gate is sealed. Defeat the Bone Captain!'); }
      }
    }
  }

  pickAcorn(a, value) {
    const S = this.state;
    a.taken = true;
    S.chain = this.t - S.lastPick < 0.6 ? Math.min(S.chain + 1, 14) : 0;
    S.lastPick = this.t;
    S.acorns += value;
    this.addCombo();
    if (value > 1) { sound.sfx('glimmer_big'); this.fx.bigCollect(a.x, a.y); this.toast(`+${value}`); }
    else { sound.sfx('glimmer', { step: S.chain, quantize: this.mx ? 16 : 0 }); this.fx.collect(a.x, a.y); }
    this.flyers.push({ im: a.img, x: a.img.x, y: a.img.y, t: 0 });
    a.img.setDepth(950);
  }

  breakJar(j) {
    const S = this.state;
    j.broken = true;
    S.jars += 1; S.jarBump = 1;
    this.addCombo();
    sound.sfx('jar_break');
    this.time.delayedCall(160, () => sound.sfx('free'));
    this.fx.jarBreak(j.x, j.y + 38);
    this.camera.shake(0.3);
    this.hitstopT = 0.05;
    j.img.destroy();
    this.tweens.add({ targets: j.chain, y: j.chain.y - 120, alpha: 0, duration: 600, ease: 'Cubic.easeIn' });
    // the freed critter does a happy loop and flies off
    const c = bsprite(this, j.x, j.y + 38, 'critter').setDepth(65);
    let ft = 0;
    const ev = this.time.addEvent({
      delay: 16, loop: true, callback: () => {
        ft += 0.016;
        c.setFrame(Math.floor(ft * 18) % 3);
        c.x = j.x + Math.sin(ft * 7) * 40 * Math.min(1, ft * 2) + ft * ft * 60;
        c.y = j.y + 38 - ft * 160 + Math.cos(ft * 7) * 20;
        c.setScale(c.baseScale * (1 + Math.min(1, ft) * 0.4));
        if (ft > 2.2) { c.setAlpha(Math.max(0, 1 - (ft - 2.2) * 2)); }
        if (ft > 2.8) { ev.remove(); c.destroy(); }
      },
    });
    const thanks = this.add.text(j.x, j.y + 6, 'Thank you!', {
      fontFamily: 'Lilita One', fontSize: '26px', color: '#fff6b0', stroke: '#2a1630', strokeThickness: 7,
    }).setOrigin(0.5).setDepth(66).setResolution(2);
    this.tweens.add({ targets: thanks, y: j.y - 60, alpha: { from: 1, to: 0 }, duration: 1500, ease: 'Cubic.easeOut', onComplete: () => thanks.destroy() });
    this.toast(`Critter freed!  ${S.jars} / ${S.jarsTotal}`);
  }

  breakBlock(bl) {
    bl.broken = true;
    bl.solid.active = false;
    bl.img.destroy();
    this.fx.crumble(bl.x + 24, bl.y + 24);
    this.fx.rocks.explode(6, bl.x + 24, bl.y + 24);
    sound.sfx('crash');
    this.camera.shake(0.3);
  }

  // A hit lands: tougher monsters stagger and flash, weaker ones burst in a shower of colour.
  // ------------------------------------------------------------------ combo
  // Hits and pickups in quick succession build a chain. When it ends, every 10 links are worth one bonus seed (5 at most).
  addCombo() {
    const S = this.state;
    if (S.done) return;
    S.combo += 1; S.comboT = COMBO_TIME; S.comboBest = Math.max(S.comboBest, S.combo);
  }

  endCombo(pay = true) {
    const S = this.state, n = S.combo;
    S.combo = 0; S.comboT = 0;
    const bonus = pay ? Math.min(5, Math.floor(n / 10)) : 0;
    if (bonus > 0) {
      S.acorns += bonus; S.total += bonus; S.bump = 1;
      S.comboBonus = { bonus, n };
      sound.sfx('glimmer_big', { vol: 0.6, pitch: 4 });
    }
  }

  hitEnemy(e, how, dir, dmg = 1) {
    this.addCombo();
    const eb = enemyBox(e), cx = e.x, cy = eb.y + eb.h / 2;
    e.hp = (e.hp === undefined ? 1 : e.hp) - dmg;
    if (e.hp > 0) {
      // once the Captain crouches for a leap nothing stops it: hits still count, but he lands where he aimed
      if (!(e.boss && (e.windT > 0 || e.leaping))) { e.hitT = e.boss ? 0.16 : 0.3; e.kbx = dir * 260; e.vy = e.boss ? 0 : -230; }
      if (e.sprite.setTintFill) e.sprite.setTintFill(0xffffff);
      this.time.delayedCall(70, () => { if (e.alive) restTint(e); });
      this.fx.burst(cx, cy, false);
      sound.sfx(e.bones ? 'bones' : 'hit'); sound.sfx('hit', { vol: 0.6 });
      this.hitstopT = 0.045; this.camera.shake(0.22);
      return;
    }
    killEnemy(this, e, how === 'blade' || how === 'shot' || e.boss ? 'punch' : how, dir);
    if (e.boss) this.bossFall(e);
    this.fx.burst(cx, cy, true);
    if (e.bones) { this.fx.bones(cx, cy); sound.sfx('bones'); }
    sound.sfx('boom');
    this.hitstopT = how === 'blade' ? 0.07 : 0.055;
    this.camera.shake(how === 'stomp' ? 0.25 : 0.38);
    // every monster gives up a seed, which flies to the counter
    this.state.acorns += 1;
    const seed = bimg(this, cx, cy, 'acorn').setDepth(950);
    this.flyers.push({ im: seed, x: cx, y: cy, t: 0 });
  }

  // ------------------------------------------------------------------ boss
  bossEngage(e) {
    this.toast('The Bone Captain!');
    sound.sfx('roar'); this.camera.shake(0.7);
    this.songNow = 'boss';
    if (sound.currentMusic() !== 'boss') sound.playMusic('boss');
  }

  // the boss lands from a leap: the ground shakes, and anyone standing nearby is knocked off their feet
  bossSlam(e, alive) {
    const p = this.player;
    this.camera.shake(0.8); sound.sfx('crash');
    this.fx.pound(e.x, e.y); this.fx.rocks.explode(10, e.x, e.y - 6);
    for (const dx of [-90, 90, -170, 170]) this.fx.landDust(e.x + dx, e.y);
    if (alive && p.onGround && Math.abs(p.x - e.x) < 200 && Math.abs(p.y - e.y) < 70 && p.hurt(e.x)) { this.fx.hit(p.x, p.y - 24); this.hitstopT = 0.06; }
  }

  bossFall(e) {
    const cx = e.x, cy = e.y - e.h / 2;
    for (let i = 0; i < 8; i++) this.time.delayedCall(i * 95, () => { const x = cx + (Math.random() - 0.5) * 150, y = cy + (Math.random() - 0.5) * 170; this.fx.burst(x, y, true); this.fx.bones(x, y); if (i % 2 === 0) sound.sfx('boom'); });
    sound.sfx('roar', { pitch: -6 }); sound.sfx('crash');
    this.camera.shake(1.0);
    for (let i = 0; i < 10; i++) this.time.delayedCall(120 + i * 60, () => { this.state.acorns += 1; this.flyers.push({ im: bimg(this, cx, cy, 'acorn').setDepth(950), x: cx + (Math.random() - 0.5) * 120, y: cy + (Math.random() - 0.5) * 120, t: 0 }); });
    this.toast('The Bone Captain falls!  The gate is open');
    if (this.E.goal) this.time.delayedCall(700, () => { this.fx.bigCollect(this.E.goal.x, this.E.goal.y - 140); sound.sfx('checkpoint'); });
  }

  // ------------------------------------------------------------------ enemy bolts
  // A slow ball of bone-fire aimed at where the player is now. Jump it, dash through it,
  // or burst it with a punch, a blade swing or a crossbow bolt.
  castOrb(e) {
    const p = this.player, big = !!e.boss;
    const dir = Math.sign(p.x - e.x) || e.faceDir || 1, sp = big ? 300 : 235;
    const x = e.x + dir * (big ? 46 : 20), y = e.y - (big ? 86 : 50);
    const dx = p.x - x, dy = (p.y - 26) - y;
    const ang = Math.max(-0.55, Math.min(0.55, Math.atan2(dy, Math.abs(dx) || 1)));
    const glow = bimg(this, x, y, big ? 'glowOrange' : 'glowPink').setDepth(42).setBlendMode('ADD');
    const im = bimg(this, x, y, 'orb').setDepth(43);
    if (big) { im.setTint(0xffd0a0); im.setScale(im.baseScale * 1.45); }
    this.orbs.push({ x, y, vx: Math.cos(ang) * sp * dir, vy: Math.sin(ang) * sp, life: 3.6, im, glow, big, r: big ? 20 : 14, t: 0, s0: im.scaleX });
    sound.sfx(big ? 'whoosh' : 'zap', { pitch: big ? -6 : 7, vol: 0.6 });
    this.fx.flash.explode(1, x, y);
  }

  popOrb(i, loud = true) {
    const o = this.orbs[i];
    this.fx.pink.explode(8, o.x, o.y); this.fx.sparkle.explode(6, o.x, o.y); this.fx.flash.explode(1, o.x, o.y);
    if (loud) sound.sfx('zap');
    o.im.destroy(); o.glow.destroy(); this.orbs.splice(i, 1);
  }

  updateOrbs(dt, alive, pb, pk) {
    const p = this.player;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt; o.life -= dt; o.x += o.vx * dt; o.y += o.vy * dt;
      const k = 1 + 0.12 * Math.sin(o.t * 18);
      o.im.setPosition(o.x, o.y).setScale(o.s0 * k); o.im.rotation += dt * 7;
      o.glow.setPosition(o.x, o.y).setScale(o.glow.baseScale * (o.big ? 2.3 : 1.6) * k).setAlpha(0.75);
      if (Math.floor(o.t * 22) !== Math.floor((o.t - dt) * 22)) this.fx.pink.explode(1, o.x - o.vx * 0.03, o.y - o.vy * 0.03);
      if (o.life <= 0 || this.level.wallAt(o.x, o.y)) { this.popOrb(i, o.life > 0); continue; }
      if (!alive) continue;
      if (pk && o.x > pk.x - o.r && o.x < pk.x + pk.w + o.r && o.y > pk.y - o.r && o.y < pk.y + pk.h + o.r) { this.popOrb(i); this.hitstopT = 0.03; continue; }
      if (o.x > pb.x - o.r && o.x < pb.x + pb.w + o.r && o.y > pb.y - o.r && o.y < pb.y + pb.h + o.r) {
        if (p.hurt(o.x - o.vx * 0.05)) { this.camera.shake(0.4); this.fx.hit(p.x, p.y - 24); this.hitstopT = 0.05; this.popOrb(i); }
      }
    }
  }

  // crossbow bolt
  shoot(x, y, dir) {
    const im = bimg(this, x, y, 'bolt').setDepth(42);
    im.setFlipX(dir < 0);
    this.bolts.push({ x, y, vx: dir * 1000, vy: -25, life: 0.85, im, dir });
    this.fx.sparkle.explode(3, x, y);
  }

  updateBolts(dt) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt; b.vy += 220 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      b.im.setPosition(b.x, b.y); b.im.rotation = Math.atan2(b.vy, Math.abs(b.vx)) * b.dir;
      let hit = b.life <= 0;
      const box = { x: b.x - 14, y: b.y - 6, w: 28, h: 12 };
      if (!hit) for (let j = this.orbs.length - 1; j >= 0; j--) { const o = this.orbs[j]; if (Math.abs(o.x - b.x) < o.r + 14 && Math.abs(o.y - b.y) < o.r + 8) { this.popOrb(j); hit = true; break; } }
      if (!hit) for (const e of this.E.enemies) { if (!e.alive || e.gone) continue; if (rectsOverlap(box, enemyBox(e))) { this.hitEnemy(e, 'shot', b.dir, 2); hit = true; break; } }
      if (!hit) for (const bl of this.E.blocks) { if (!bl.broken && rectsOverlap(box, { x: bl.x, y: bl.y, w: T, h: T })) { this.breakBlock(bl); hit = true; break; } }
      if (!hit) for (const j of this.E.jars) { if (!j.broken && rectsOverlap(box, { x: j.x - 26, y: j.y + 4, w: 52, h: 70 })) { this.breakJar(j); hit = true; break; } }
      if (!hit && this.level.wallAt(b.x + b.dir * 12, b.y)) hit = true;
      if (hit) { this.fx.sparkle.explode(6, b.x, b.y); this.fx.flash.explode(1, b.x, b.y); b.im.destroy(); this.bolts.splice(i, 1); }
    }
  }

  // ground pound landed
  onPound(x, y) {
    const p = this.player;
    this.fx.pound(x, y);
    this.camera.shake(0.5);
    sound.sfx('stomp', { pitch: -5 });
    sound.sfx('crash', { vol: 0.6 });
    let broke = false;
    for (const bl of this.E.blocks) {
      if (bl.broken) continue;
      if (Math.abs(bl.y - y) < 4 && x + p.w / 2 > bl.x && x - p.w / 2 < bl.x + T) { this.breakBlock(bl); broke = true; }
    }
    if (broke) { p.onGround = false; p.ground = null; p.pounding = true; p.poundHang = 0; }
    for (const e of this.E.enemies) {
      if (!e.alive || e.flying) continue;
      if (Math.abs(e.x - x) < 140 && Math.abs(e.y - y) < 30) this.hitEnemy(e, 'pound', Math.sign(e.x - x) || 1, 2);
    }
  }

  toast(msg, big = false) { this.state.toast = { msg, big, t: 0 }; }

  // ------------------------------------------------------------------ falling, dying, respawning
  checkFalls(dt) {
    const p = this.player;
    if (!p.dead && !this.respawning && p.y > this.level.h + 140) {
      p.hearts -= 1;
      if (p.hearts <= 0) p.die();
      else { sound.sfx('hurt'); this.respawn(false); }
    }
    if (p.dead) {
      if (this.deathT < 0) {
        this.deathT = 0;
        this.camera.shake(0.5);
        this.fx.pop(p.x, p.y - 24);
        this.tweens.add({ targets: this.hero.img, scale: this.hero.img.scale * 1.2, duration: 200, yoyo: true });
      }
      this.deathT += dt;
      if (this.deathT > 1.1) { this.deathT = -1; this.respawn(true); }
    }
  }

  respawn(full) {
    if (this.respawning) return;
    this.respawning = true;
    const p = this.player, cam = this.cameras.main;
    p.frozen = true;
    cam.fadeOut(180, 20, 10, 40);
    cam.once('camerafadeoutcomplete', () => {
      this.respawning = false;
      const hearts = full ? p.maxHearts : p.hearts;
      p.reset(this.spawnPoint.x, this.spawnPoint.y);
      for (let i = this.orbs.length - 1; i >= 0; i--) this.popOrb(i, false);
      p.hearts = hearts;
      p.invuln = 1.2;
      this.hero.img.setScale(1 / this.hero.s);
      this.camera.snapTo(p.x, p.y);
      if (this.boss && this.boss.alive) {
        const b = this.boss;
        b.x = b.homeX; b.y = b.homeY; b.vx = 0; b.vy = 0; b.awake = false; b.leaping = false; b.windT = 0; b.leapT = 3.2; b.hitT = 0; b.onGround = true;
        if (b.sprite.baseScale0) b.sprite.setScale(b.sprite.baseScale0); restTint(b);
      }
      if (this.chase) {
        this.chase.x = Math.max(0, p.x - 560); this.chase.delay = 1.2;
        this.camera.x = this.chase.x;
        this.time.delayedCall(200, () => { sound.sfx('roar'); this.toast('RUN!', true); });
      }
      if (this.mx) {
        const M = this.mx, cpb = this.spawnPoint.beat;
        M.hold = cpb; M.clock = cpb - 4; M.beat = cpb - 4; M.count = null;
        sound.playMusic(this.def.music, { fromBeat: cpb - 4, fadeIn: 0 });
      }
      sound.sfx('respawn');
      cam.fadeIn(260, 20, 10, 40);
    });
  }

  finish() {
    const p = this.player, S = this.state, G = this.E.goal;
    if (S.combo > 0) this.endCombo();       // a chain still running at the gate is paid out
    G.reached = true; S.done = true;
    p.won = true;
    if (this.chase) { this.chase.doneT = this.t; sound.sfx('roar', { pitch: -5 }); }
    sound.stopMusic({ fadeOut: 0.6 });
    sound.sfx('win');
    this.fx.checkpoint(G.x, G.y - 150);
    this.fx.bigCollect(G.x, G.y - 120);
    this.tweens.add({ targets: G.glow, scale: G.glow.baseScale * 7, alpha: 1, duration: 900, yoyo: true });
    this.time.delayedCall(2300, () => {
      this.cameras.main.fadeOut(400, 255, 246, 220);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.stop('HUD');
        this.scene.start('Results', {
          level: this.levelId, acorns: S.acorns, total: S.total, jars: S.jars, jarsTotal: S.jarsTotal, time: S.time,
        });
      });
    });
  }

  pauseGame() {
    if (this.mx) { this.mx.pausedAt = this.mx.beat; sound.stopMusic({ fadeOut: 0.08 }); }
    sound.sfx('pause');
    sound.loop('glide', false); sound.loop('wallslide', false);
    sound.setVolume({ music: 0.18 });
    this.scene.pause();
    this.scene.get('HUD').showPause(true);
  }
}
