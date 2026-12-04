// A Phaser canvas texture that Zip is redrawn into every frame.
import { drawHero, HERO_W, HERO_H, HERO_AX, HERO_AY } from '../art/hero.js';
import { view } from '../engine/view.js';

export class HeroSprite {
  constructor(scene, key, depth = 40, scale = 1) {
    const s = view.artScale * scale;
    this.s = s;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, Math.ceil(HERO_W * s), Math.ceil(HERO_H * s));
    this.img = scene.add.image(0, 0, key).setOrigin(HERO_AX / HERO_W, HERO_AY / HERO_H).setScale(scale / s).setDepth(depth);
  }
  draw(pose, x, y) {
    const g = this.tex.context, s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.tex.width, this.tex.height);
    g.setTransform(s, 0, 0, s, HERO_AX * s, HERO_AY * s);
    g.lineJoin = 'round'; g.lineCap = 'round';
    drawHero(g, pose);
    this.tex.refresh();
    this.img.setPosition(x, y);
  }
}

// A simple standalone pose for menus.
export function idlePose(t, extra = {}) {
  const tail = [];
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    tail.push({ x: -10 - Math.sin(u * 2.3) * 15 - u * 5 + Math.sin(t * 2.2) * 3 * u, y: -14 - u * 44 + Math.sin(u * 3.1) * 5 });
  }
  return {
    facing: 1, state: 'idle', time: t, runPhase: 0, speedK: 1, squash: 1, lean: 0, bob: Math.sin(t * 2.6) * 0.6,
    blink: (t % 3.7) < 0.12 ? 1 : 0, expr: 'smile', punch: -1, glide: 0, lookY: 0, tail, ...extra,
  };
}
