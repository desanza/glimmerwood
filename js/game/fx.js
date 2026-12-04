// Particle effects (Phaser emitters) for dust, sparkles, hits, debris.
import { texMeta } from '../engine/view.js';

export class FX {
  constructor(scene) {
    this.scene = scene;
    const mk = (key, cfg, depth = 50) => {
      const k = 1 / texMeta(key).s;
      const c = { ...cfg, emitting: false };
      if (cfg.scale) c.scale = { start: cfg.scale.start * k, end: cfg.scale.end * k, ease: cfg.scale.ease || 'Linear' };
      const e = scene.add.particles(0, 0, key, c);
      e.setDepth(depth);
      return e;
    };
    this.dust = mk('dust', { lifespan: { min: 260, max: 520 }, speed: { min: 30, max: 140 }, angle: { min: 190, max: 350 }, scale: { start: 0.6, end: 0.08 }, alpha: { start: 0.9, end: 0 }, gravityY: -50 }, 45);
    this.sparkle = mk('spark', { lifespan: { min: 300, max: 650 }, speed: { min: 70, max: 280 }, scale: { start: 0.75, end: 0 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD' }, 61);
    this.gold = mk('glowGold', { lifespan: { min: 220, max: 480 }, speed: { min: 20, max: 140 }, scale: { start: 0.9, end: 0 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD' }, 60);
    this.pink = mk('glowPink', { lifespan: { min: 300, max: 600 }, speed: { min: 40, max: 200 }, scale: { start: 0.9, end: 0 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD' }, 60);
    this.cyan = mk('glowCyan', { lifespan: { min: 260, max: 560 }, speed: { min: 40, max: 220 }, scale: { start: 0.8, end: 0 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD' }, 60);
    this.stars = mk('star', { lifespan: 650, speed: { min: 160, max: 340 }, scale: { start: 0.75, end: 0.15 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, gravityY: 650 }, 62);
    this.shards = mk('shard', { lifespan: 900, speed: { min: 120, max: 330 }, angle: { min: 200, max: 340 }, gravityY: 950, rotate: { min: 0, max: 360 }, scale: { start: 1.1, end: 0.8 }, alpha: { start: 1, end: 0 } }, 62);
    this.rocks = mk('rock', { lifespan: 800, speed: { min: 120, max: 300 }, angle: { min: 200, max: 340 }, gravityY: 1000, rotate: { min: 0, max: 360 }, scale: { start: 1.2, end: 0.9 }, alpha: { start: 1, end: 0.2 } }, 62);
    this.ring = mk('ring', { lifespan: 380, speed: 0, scale: { start: 0.3, end: 2.4 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD' }, 58);
    this.flash = mk('glowWhite', { lifespan: 200, speed: 0, scale: { start: 0.8, end: 2.6 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD' }, 63);
    this.trail = mk('glowCyan', { lifespan: 320, speed: 0, scale: { start: 0.42, end: 0 }, alpha: { start: 0.55, end: 0 }, blendMode: 'ADD' }, 38);
    this.bub = mk('ring', { lifespan: { min: 700, max: 1500 }, speedX: { min: -30, max: 30 }, speedY: { min: -150, max: -70 }, scale: { start: 0.1, end: 0.26 }, alpha: { start: 0.9, end: 0 } }, 62);
    const RAINBOW = [0xff4f9c, 0xffd84a, 0x4fe0ff, 0x8fe36a, 0xff8a3a, 0xc08aff, 0xffffff];
    this.confetti = mk('star', { lifespan: { min: 420, max: 900 }, speed: { min: 180, max: 520 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, gravityY: 700, tint: RAINBOW }, 63);
    this.glitter = mk('spark', { lifespan: { min: 300, max: 800 }, speed: { min: 120, max: 460 }, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD', tint: RAINBOW }, 64);
    this.puff = mk('dust', { lifespan: { min: 350, max: 700 }, speed: { min: 40, max: 200 }, scale: { start: 0.5, end: 1.5 }, alpha: { start: 0.75, end: 0 }, tint: [0xff8ac8, 0xffe08a, 0x8ae8ff, 0xb8ff9a, 0xd0a8ff] }, 59);
    this.bone = mk('rock', { lifespan: 900, speed: { min: 160, max: 420 }, angle: { min: 200, max: 340 }, gravityY: 1100, rotate: { min: 0, max: 720 }, scale: { start: 1.1, end: 0.8 }, alpha: { start: 1, end: 0.3 }, tint: 0xf4ead8 }, 62);
    this.leaf = mk('leafGreen', { lifespan: 1400, speed: { min: 40, max: 160 }, angle: { min: 200, max: 340 }, gravityY: 220, rotate: { min: 0, max: 360 }, scale: { start: 1, end: 0.8 }, alpha: { start: 1, end: 0 } }, 62);
  }
  bubbles(x, y, n = 3) { this.bub.explode(n, x, y); }
  dashStart(x, y, dir) { this.ring.explode(1, x, y); this.dust.explode(7, x - dir * 8, y + 20); this.sparkle.explode(5, x, y); }
  dashTrail(x, y) { this.trail.explode(2, x, y); this.cyan.explode(1, x, y); }
  // a shower of colour: small for a hit, big for a defeated monster
  burst(x, y, big) {
    this.confetti.explode(big ? 18 : 6, x, y); this.glitter.explode(big ? 22 : 8, x, y); this.puff.explode(big ? 10 : 3, x, y);
    this.flash.explode(1, x, y); this.ring.explode(big ? 2 : 1, x, y);
  }
  bones(x, y) { this.bone.explode(10, x, y); }
  jumpDust(x, y) { this.dust.explode(7, x, y - 2); }
  landDust(x, y, k) { this.dust.explode(Math.round(4 + k * 10), x, y - 2); }
  stepDust(x, y, big) { this.dust.explode(big ? 2 : 1, x, y - 2); }
  wallJump(x, y) { this.dust.explode(6, x, y); this.sparkle.explode(3, x, y); }
  collect(x, y) { this.sparkle.explode(7, x, y); this.gold.explode(5, x, y); }
  bigCollect(x, y) { this.sparkle.explode(16, x, y); this.pink.explode(12, x, y); this.flash.explode(1, x, y); }
  hit(x, y) { this.flash.explode(1, x, y); this.stars.explode(5, x, y); }
  pop(x, y) { this.stars.explode(6, x, y); this.pink.explode(8, x, y); this.dust.explode(6, x, y); this.flash.explode(1, x, y); }
  pound(x, y) { this.dust.explode(16, x, y - 4); this.ring.explode(1, x, y - 8); this.rocks.explode(8, x, y); }
  jarBreak(x, y) { this.shards.explode(16, x, y); this.sparkle.explode(12, x, y); this.cyan.explode(10, x, y); }
  crumble(x, y) { this.rocks.explode(9, x, y); this.dust.explode(6, x, y); }
  bounce(x, y) { this.cyan.explode(14, x, y); this.ring.explode(1, x, y - 10); this.sparkle.explode(6, x, y); }
  checkpoint(x, y) { this.sparkle.explode(18, x, y); this.gold.explode(14, x, y); this.leaf.explode(8, x, y); }
  glideTrail(x, y) { this.trail.explode(1, x, y); }
}
