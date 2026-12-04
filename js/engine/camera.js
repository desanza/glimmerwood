import { VIEW_W, VIEW_H } from './view.js';
import { clamp, damp, noise1 } from './util.js';

// Smooth platformer camera: look-ahead in the running direction, a vertical "platform snap"
// window, level bounds, optional auto-scroll and trauma-based screen shake.
export class Camera {
  constructor() {
    this.x = 0; this.y = 0;          // top-left of the view in world units
    this.lead = 0;
    this.bounds = { x: 0, y: -2000, w: 100000, h: 4000 };
    this.trauma = 0; this.shakeT = 0;
    this.ox = 0; this.oy = 0;        // shake offset this frame
    this.auto = null;                // { speed } when auto-scrolling horizontally
    this.focusY = 0;
    this.zoom = 1;
  }

  snapTo(px, py) {
    this.x = px - VIEW_W * 0.4;
    this.focusY = py;
    this.y = py - VIEW_H * 0.62;
    this.clampToBounds();
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  update(dt, target) {
    // Horizontal
    if (this.auto) {
      this.x += this.auto.speed * dt;
    } else {
      const want = clamp(target.vx * 0.32, -150, 150) + target.facing * 40;
      this.lead = damp(this.lead, want, 2.2, dt);
      const tx = target.x + this.lead - VIEW_W * 0.5;
      this.x = damp(this.x, tx, 7.5, dt);
    }
    // Vertical: follow the ground the player stands on; while airborne only when leaving a window.
    const py = target.y;
    if (target.onGround || target.wallSliding) this.focusY = damp(this.focusY, py, 6, dt);
    else {
      if (py < this.focusY - 150) this.focusY = py + 150;
      if (py > this.focusY + 60) this.focusY = damp(this.focusY, py - 60, 14, dt);
      if (target.vy > 900) this.focusY = damp(this.focusY, py, 6, dt);
    }
    const ty = this.focusY - VIEW_H * 0.6;
    this.y = damp(this.y, ty, 5.5, dt);
    this.clampToBounds();

    // Shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.shakeT += dt * 30;
    const s = this.trauma * this.trauma;
    this.ox = 18 * s * noise1(this.shakeT, 11);
    this.oy = 14 * s * noise1(this.shakeT, 37);
  }

  clampToBounds() {
    const b = this.bounds;
    this.x = clamp(this.x, b.x, b.x + b.w - VIEW_W);
    this.y = clamp(this.y, b.y, b.y + b.h - VIEW_H);
  }

  // Integer-ish view position used for rendering (snapped to device pixels to avoid shimmer).
  viewX(scale) { return Math.round((this.x + this.ox) * scale) / scale; }
  viewY(scale) { return Math.round((this.y + this.oy) * scale) / scale; }
}
