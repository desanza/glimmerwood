// Places backdrop layers in world space every frame so they scroll at their own speed.
import { bimg, VIEW_W, VIEW_H } from '../engine/view.js';

export class Parallax {
  constructor(scene, backdrop, camBase) {
    this.scene = scene;
    this.camBase = camBase;
    this.layers = [];
    for (const L of backdrop.layers) {
      if (L.fixed) {
        const im = bimg(scene, 0, 0, L.key).setOrigin(0, 0).setDepth(L.depth ?? -100);
        im.setDisplaySize(VIEW_W + 80, VIEW_H + 80);
        this.layers.push({ L, ims: [im] });
      } else if (L.ray) {
        const ims = L.items.map((it) => bimg(scene, 0, 0, L.key).setOrigin(0.5, 0).setDepth(L.depth).setBlendMode('ADD').setAlpha(it.a).setRotation(it.r));
        this.layers.push({ L, ims });
      } else {
        const n = Math.ceil(VIEW_W / L.w) + 1;
        const ims = [];
        for (let k = 0; k < n; k++) ims.push(bimg(scene, 0, 0, L.key).setOrigin(0, 0).setDepth(L.depth).setAlpha(L.alpha ?? 1));
        this.layers.push({ L, ims });
      }
    }
  }

  update(cx, cy, t = 0) {
    for (const { L, ims } of this.layers) {
      if (L.fixed) { ims[0].setPosition(cx - 40, cy - 40); continue; }
      if (L.ray) {
        const W = VIEW_W + 700;
        L.items.forEach((it, i) => {
          const sx = (((it.x - cx * L.p) % W) + W) % W - 350;
          ims[i].setPosition(cx + sx, cy + (L.y || 0));
          ims[i].setAlpha(it.a * (0.75 + 0.25 * Math.sin(t * 0.7 + i * 1.7)));
        });
        continue;
      }
      const W = L.w;
      const off = (((cx * L.p + (L.drift || 0) * t + (L.start || 0)) % W) + W) % W;   // drift: slow movement of its own (clouds)
      // foreground layers stay locked to the screen vertically; the rest drift by py
      const y = L.depth >= 900 ? cy + L.y : cy * (1 - L.py) + this.camBase * L.py + L.y;
      for (let k = 0; k < ims.length; k++) ims[k].setPosition(cx - off + k * W, y);
    }
  }
}
