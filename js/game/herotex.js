// A Phaser canvas texture that the hero (Moya) is redrawn into every frame.
import { drawHero, HERO_W, HERO_H, HERO_AX, HERO_AY } from '../art/hero.js';
import { view } from '../engine/view.js';

export class HeroSprite {
  constructor(scene, key, depth = 40, scale = 1) {
    // In levels she is drawn at twice the screen's pixel density and scaled down (crisper edges and details);
    // phones and the big menu versions keep the plain density.
    const dens = view.lowFx || scale > 1.2 || /[?&]hero1x/.test(location.search) ? view.artScale : Math.min(3, Math.max(1.5, view.zoom * 2));
    const s = dens * scale;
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
    tail.push({ x: -5 - u * 13 + Math.sin(t * 2.2) * 3 * u, y: -38 + u * 31 - Math.sin(u * 3.1) * 3 });   // cape hangs from the neck
  }
  return {
    facing: 1, state: 'idle', time: t, runPhase: 0, speedK: 1, squash: 1, lean: 0, bob: Math.sin(t * 2.6) * 0.6,
    blink: (t % 3.7) < 0.12 ? 1 : 0, expr: 'smile', punch: -1, glide: 0, lookY: 0, tail, ...extra,
  };
}

// A running or gliding pose (for thumbnails and menus).
export function actionPose(state, t = 0.3, extra = {}) {
  const tail = [];
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    if (state === 'glide') tail.push({ x: -5 - u * 44, y: -40 - u * 6 + Math.sin(u * 5 - t * 10) * 3 * u });
    else tail.push({ x: -5 - u * 38, y: -38 + u * 9 + Math.sin(u * 4 - t * 14) * 4 * u });
  }
  return {
    facing: 1, state, time: t, runPhase: t * 22, speedK: 1.2, squash: 1, lean: state === 'run' ? 0.14 : 0, bob: 0, blink: 0,
    expr: 'open', punch: -1, glide: state === 'glide' ? 1 : 0, lookY: 0, sprint: state === 'run', tail, ...extra,
  };
}
