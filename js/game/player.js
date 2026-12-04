// Zip's controller: tight platformer movement (accel curves, coyote time, jump buffer,
// variable jump, glide, wall slide/jump, punch, ground pound) + animation state.
import { T } from './level.js';
import { clamp, approach, damp, lerp } from '../engine/util.js';
import { input } from '../engine/input.js';
import { sound } from './sound.js';

export const PHYS = {
  runMax: 335, sprintMax: 485, accel: 2800, decel: 3400, turn: 5200, airAccel: 2000, airDecel: 650,
  gravUp: 2350, gravDown: 3300, jumpV: 965, cut: 0.45, maxFall: 1080,
  coyote: 0.1, buffer: 0.14, glideFall: 115, glideMax: 345,
  wallSlide: 200, wallJumpX: 430, wallJumpY: 910, wallLock: 0.16,
  stomp: 760, stompHold: 1020, pad: 1390,
  punchTime: 0.27, punchCool: 0.05, poundV: 1450,
};

// underwater movement: steer freely, hold jump (or up) to rise, let go to sink slowly
export const SWIM = { maxX: 255, accel: 1150, drag: 520, up: 235, down: 250, sink: 52, accelY: 950, kick: 270 };

const ATTACK_TIME = { none: 0.27, blade: 0.34, bow: 0.3 };

// dash (dodge-roll): a short, fast burst. Moya cannot be hurt while it lasts, monsters she passes
// through take a hit, and it works once per jump in the air.
export const DASH = { speed: 900, time: 0.2, cool: 0.45, safe: 0.1 };

export class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.w = 26; this.h = 48;
    this.reset(x, y);
    this.hearts = 3; this.maxHearts = 3;
    this.weapon = 'none'; this.hasBlade = false; this.ammo = 0;   // 'none' (fists) | 'blade' | 'bow'
  }

  // pick up a weapon ('blade' or 'bow')
  equip(kind) {
    if (kind === 'blade') { this.hasBlade = true; if (this.weapon !== 'bow') this.weapon = 'blade'; }
    if (kind === 'bow') { this.weapon = 'bow'; this.ammo += 15; }
  }

  reset(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.facing = 1;
    this.onGround = false; this.ground = null; this.coyote = 0; this.jumpBuf = 0; this.attackBuf = 0;
    this.jumping = false; this.jumpHeld = false; this.padLaunch = false;
    this.gliding = false; this.glideAmt = 0; this.glidePress = false;
    this.wallSliding = false; this.wallDir = 0; this.wallLock = 0;
    this.punchT = -1; this.punchCool = 0; this.punchUp = false; this.punchHits = new Set();
    this.pounding = false; this.poundHang = 0;
    this.dashT = -1; this.dashBuf = 0; this.dashCool = 0; this.dashSafe = 0; this.dashDir = 1; this.airDash = true; this.dashHits = new Set();
    this.invuln = 0; this.hurtT = 0; this.dead = false; this.deadT = 0; this.won = false; this.wonT = 0;
    this.dropT = 0; this.dropThrough = false;
    this.moveX = 0; this.sprint = false; this.down = false; this.up = false;
    this.landT = 0; this.stepT = 0; this.airT = 0; this.peakVy = 0;
    this.anim = { time: 0, runPhase: 0, squash: 1, squashV: 0, lean: 0, blink: 0, blinkT: 2.5, bob: 0 };
    this.tail = [];
    for (let i = 0; i < 9; i++) this.tail.push({ x: x - 5 - i * 1.6, y: y - 38 + i * 3.9 });
    this.frozen = false;
    this.autoRun = 0;
  }

  // ---- once per frame: read input ----
  control() {
    if (this.dead || this.won || this.frozen) { this.moveX = 0; this.jumpHeld = false; return; }
    this.moveX = input.x;
    this.sprint = input.down.sprint;
    this.down = input.down.down;
    this.up = input.down.up;
    if (input.pressed.jump) this.jumpBuf = PHYS.buffer;
    this.jumpHeld = input.down.jump;
    if (input.pressed.attack) this.attackBuf = 0.12;
    if (input.pressed.dash) this.dashBuf = 0.14;
  }

  touchingWall(level, dir) {
    const x = this.x + dir * (this.w / 2 + 1.5);
    return level.wallAt(x, this.y - this.h * 0.25) && level.wallAt(x, this.y - this.h * 0.75);
  }

  // ---- fixed substep ----
  step(dt, level) {
    const A = this.anim;
    if (this.dead) { this.deadT += dt; return; }
    if (this.won) { this.wonT += dt; this.vx = approach(this.vx, 0, 1800 * dt); }

    this.coyote -= dt; this.jumpBuf -= dt; this.attackBuf -= dt; this.wallLock -= dt;
    this.invuln -= dt; this.punchCool -= dt; this.hurtT -= dt; this.dropT -= dt;
    this.dashBuf -= dt; this.dashCool -= dt; this.dashSafe -= dt;

    // ---- dash ----
    if (this.dashBuf > 0 && this.dashT < 0 && this.dashCool <= 0 && this.hurtT <= 0 && !this.pounding && !this.autoRun && !this.won
        && (this.onGround || this.airDash || this.swim)) {
      this.dashBuf = 0; this.dashT = 0; this.dashHits.clear();
      this.dashDir = this.moveX !== 0 ? this.moveX : (this.wallSliding ? -this.wallDir : this.facing);
      this.facing = this.dashDir;
      if (!this.onGround && !this.swim) this.airDash = false;
      if (this.wallSliding) sound.loop('wallslide', false);
      this.punchT = -1; this.gliding = false; this.wallSliding = false; this.jumping = false; this.padLaunch = false;
      this.anim.squash = 0.82;
      sound.sfx('whoosh', { pitch: 5, vol: 0.9 }); sound.sfx('glide_open', { pitch: 7, vol: 0.5 });
      this.scene.fx.dashStart(this.x, this.y - 22, this.dashDir);
    }
    if (this.dashT >= 0) {                 // straight ahead, no gravity, until time is up or a wall stops it
      this.dashT += dt;
      this.vx = this.dashDir * DASH.speed; this.vy = 0;
      this.dropThrough = false;
      if (this.onGround && this.ground && typeof this.ground === 'object') { this.x += this.ground.dx; this.y += this.ground.dy; }   // still carried by a moving platform
      const wall = level.moveX(this, this.vx * dt);
      if (this.onGround && !this.swim) {       // a ground dash hugs the floor, and leaves it at a ledge
        const hy = level.moveY(this, 3);
        if (hy && hy !== 'ceil') this.ground = hy; else { this.y -= 3; this.onGround = false; this.ground = null; }
      }
      if (wall || this.dashT >= DASH.time) {
        this.dashT = -1; this.dashCool = DASH.cool; this.dashSafe = DASH.safe;
        this.vx = wall ? 0 : this.dashDir * (this.swim ? SWIM.maxX : PHYS.runMax);
      }
      return;
    }

    // ---- attack ----
    if (this.attackBuf > 0 && this.punchCool <= 0 && this.punchT < 0 && !this.pounding && this.hurtT <= 0) {
      this.attackBuf = 0;
      if (!this.onGround && this.down && !this.swim) {
        this.pounding = true; this.poundHang = 0.13; this.vx = 0; this.vy = 0; this.gliding = false;
        sound.sfx('whoosh', { pitch: -4 });
      } else {
        this.punchT = 0; this.punchUp = this.up && this.weapon !== 'bow'; this.punchHits.clear();
        this.punchKind = this.weapon; this.punchDur = ATTACK_TIME[this.weapon]; this.shot = false;
        sound.sfx(this.weapon === 'blade' ? 'slash' : this.weapon === 'bow' ? 'shoot' : 'punch', { pitch: Math.random() * 2 - 1 });
        if (this.weapon !== 'none') sound.sfx('whoosh', { vol: 0.5, pitch: this.weapon === 'bow' ? 6 : 2 });
        if (!this.onGround && this.vy > -100) this.vy = Math.min(this.vy, 40);
      }
    }
    if (this.punchT >= 0) {
      this.punchT += dt;
      if (this.punchKind === 'bow' && !this.shot && this.punchT > 0.07) {      // loose a bolt
        this.shot = true; this.ammo -= 1;
        this.scene.shoot(this.x + this.facing * 26, this.y - 36, this.facing);
      }
      if (this.punchT >= (this.punchDur || PHYS.punchTime)) {
        this.punchT = -1; this.punchCool = PHYS.punchCool;
        if (this.weapon === 'bow' && this.ammo <= 0) { this.ammo = 0; this.weapon = this.hasBlade ? 'blade' : 'none'; this.scene.toast(this.hasBlade ? 'Out of bolts: blade ready' : 'Out of bolts'); }
      }
    }

    if (this.swim) { this.swimStep(dt, level); return; }

    // ---- horizontal ----
    const ctrl = this.wallLock > 0 || this.hurtT > 0 ? 0.15 : 1;
    let max = this.sprint ? PHYS.sprintMax : PHYS.runMax;
    if (this.gliding) max = PHYS.glideMax;
    const target = this.moveX * max;
    let a;
    if (this.onGround) {
      if (this.moveX !== 0) a = (this.vx !== 0 && Math.sign(this.vx) !== this.moveX) ? PHYS.turn : PHYS.accel;
      else a = PHYS.decel;
      if (this.punchT >= 0 && this.moveX === 0) a = PHYS.decel * 1.5;
    } else {
      a = this.moveX !== 0 ? PHYS.airAccel : PHYS.airDecel;
    }
    if (this.autoRun && !this.won && !this.dead) { this.vx = this.hurtT > 0 ? this.autoRun * 0.6 : this.autoRun; this.facing = 1; }
    else if (!this.pounding) this.vx = approach(this.vx, target, a * ctrl * dt);
    if (this.moveX !== 0 && this.wallLock <= 0 && this.punchT < 0 && !this.wallSliding && this.hurtT <= 0) this.facing = this.moveX;

    // ---- jump / wall jump / glide start ----
    if (this.jumpBuf > 0 && !this.pounding && this.hurtT <= 0) {
      if (this.onGround || this.coyote > 0) {
        if (this.down && this.ground && this.isOnOneWay(level)) {
          this.dropT = 0.22; this.jumpBuf = 0; this.onGround = false; this.y += 2;
        } else this.doJump();
      } else if (this.wallSliding || this.touchingWall(level, -this.facing) || this.touchingWall(level, this.facing)) {
        let dir = this.wallSliding ? -this.wallDir : (this.touchingWall(level, this.facing) ? -this.facing : this.facing);
        this.vx = dir * PHYS.wallJumpX; this.vy = -PHYS.wallJumpY; this.facing = dir;
        this.wallLock = PHYS.wallLock; this.jumping = true; this.jumpBuf = 0; this.wallSliding = false; this.gliding = false;
        A.squash = 1.22; this.scene.fx.wallJump(this.x - dir * 14, this.y - 24, dir);
        sound.sfx('walljump');
      } else if (!this.gliding && this.jumpHeld && !this.glidePress) {
        // start gliding, but keep the jump buffer: if we land within it, we still get the jump
        this.gliding = true; this.glidePress = true; this.jumping = false;
        if (this.vy > 0) this.vy *= 0.35;
        sound.sfx('glide_open');
      }
    }
    if (!this.jumpHeld) this.glidePress = false;
    if (this.gliding && (!this.jumpHeld || this.onGround || this.wallSliding || this.pounding)) this.gliding = false;

    // ---- gravity ----
    if (this.pounding) {
      if (this.poundHang > 0) { this.poundHang -= dt; this.vy = 0; }
      else this.vy = PHYS.poundV;
    } else if (this.gliding) {
      this.vy += PHYS.gravDown * dt;
      if (this.vy > PHYS.glideFall) this.vy = approach(this.vy, PHYS.glideFall, 5200 * dt);
    } else {
      let g = PHYS.gravDown;
      if (this.vy < 0 && (this.jumpHeld || this.padLaunch)) g = PHYS.gravUp;
      if (Math.abs(this.vy) < 110 && this.jumpHeld && !this.onGround) g *= 0.55; // floaty apex
      if (this.punchT >= 0 && this.punchT < 0.16 && !this.onGround) g *= 0.15;   // air punch hang
      this.vy += g * dt;
    }
    if (this.jumping && this.vy < 0 && !this.jumpHeld && !this.padLaunch) { this.vy *= PHYS.cut; this.jumping = false; }
    if (this.vy >= 0) { this.jumping = false; this.padLaunch = false; }

    // ---- wall slide ----
    const wasSliding = this.wallSliding;
    this.wallSliding = false;
    if (!this.onGround && this.vy > 0 && !this.pounding && this.moveX !== 0 && this.wallLock <= 0 && this.touchingWall(level, this.moveX)) {
      this.wallSliding = true; this.wallDir = this.moveX; this.facing = -this.moveX; this.gliding = false; this.airDash = true;
      if (this.vy > PHYS.wallSlide) this.vy = approach(this.vy, PHYS.wallSlide, 6000 * dt);
    }
    if (this.wallSliding !== wasSliding) sound.loop('wallslide', this.wallSliding, { vol: 0.6 });
    if (this.vy > PHYS.maxFall) this.vy = PHYS.maxFall;

    // ---- ride moving platforms ----
    if (this.onGround && this.ground && typeof this.ground === 'object') {
      this.x += this.ground.dx; this.y += this.ground.dy;
    }

    // ---- move & collide ----
    this.dropThrough = this.dropT > 0;
    const hx = level.moveX(this, this.vx * dt);
    if (hx) this.vx = 0;
    const prevGround = this.onGround;
    const startY = this.y, dy = this.vy * dt;
    const hy = level.moveY(this, dy);
    if (hy === 'ceil') {
      // corner correction: slide around ceiling corners
      let fixed = false;
      for (const off of [3, 6, 9, 12]) {
        for (const s of [-1, 1]) {
          const tx = this.x + s * off;
          if (level.boxFree(tx, startY + dy, this.w, this.h)) { this.x = tx; this.y = startY + dy; fixed = true; break; }
        }
        if (fixed) break;
      }
      if (!fixed) { this.vy = Math.max(this.vy, 0) * 0; this.jumping = false; }
    } else if (hy && this.vy >= 0) {
      this.onGround = true; this.ground = hy;
      if (!prevGround) this.land(level);
      this.vy = 0;
    } else if (dy !== 0) {
      this.onGround = false; this.ground = null;
    }
    if (this.onGround) { this.coyote = PHYS.coyote; this.airT = 0; this.airDash = true; }
    else { this.airT += dt; this.peakVy = Math.max(this.peakVy, this.vy); }

    if (this.onGround && this.ground && typeof this.ground === 'object' && !this.ground.active) { this.onGround = false; this.ground = null; }
  }

  swimStep(dt, level) {
    const ctrl = this.hurtT > 0 ? 0.2 : 1;
    this.vx = approach(this.vx, this.moveX * SWIM.maxX, (this.moveX !== 0 ? SWIM.accel : SWIM.drag) * ctrl * dt);
    const rise = this.jumpHeld || this.up;
    this.vy = approach(this.vy, rise ? -SWIM.up : this.down ? SWIM.down : SWIM.sink, SWIM.accelY * ctrl * dt);
    if (this.jumpBuf > 0 && this.hurtT <= 0) {            // each fresh press is a swimming stroke
      this.jumpBuf = 0; this.vy = Math.min(this.vy, -SWIM.kick); this.strokeT = 0;
      sound.sfx('splash', { vol: 0.3, pitch: 5 });
      this.scene.fx.bubbles(this.x, this.y - 34, 4);
    }
    this.strokeT = (this.strokeT || 0) + dt;
    if (this.moveX !== 0 && this.punchT < 0 && this.hurtT <= 0) this.facing = this.moveX;
    this.gliding = false; this.wallSliding = false; this.pounding = false; this.jumping = false;
    if (level.moveX(this, this.vx * dt)) this.vx = 0;
    const hy = level.moveY(this, this.vy * dt);
    if (hy === 'ceil') this.vy = Math.max(this.vy, 0);
    else if (hy && this.vy >= 0) { this.onGround = true; this.ground = hy; this.vy = 0; }
    else { this.onGround = false; this.ground = null; }
    this.airT = 0; this.peakVy = 0;
  }

  isOnOneWay(level) {
    if (this.ground && typeof this.ground === 'object') return !!this.ground.oneWay;
    const ty = Math.floor((this.y + 2) / T);
    return level.isOneWay(Math.floor((this.x - this.w / 2 + 2) / T), ty) && level.isOneWay(Math.floor((this.x + this.w / 2 - 2) / T), ty);
  }

  doJump(v = PHYS.jumpV) {
    this.vy = -v; this.jumping = true; this.jumpBuf = 0; this.coyote = 0; this.onGround = false; this.ground = null;
    this.anim.squash = 1.24;
    this.scene.fx.jumpDust(this.x, this.y);
    sound.sfx('jump', { pitch: (Math.random() - 0.5) * 1.5 });
  }

  launch(v) { // bounce pad / stomp bounce
    this.vy = -v; this.jumping = false; this.padLaunch = true; this.onGround = false; this.ground = null; this.gliding = false; this.pounding = false;
    this.airDash = true; this.dashT = -1;
    this.anim.squash = 1.3;
  }

  land(level) {
    const impact = this.peakVy;
    this.peakVy = 0;
    const k = clamp(impact / 1000, 0.15, 1);
    this.anim.squash = 1 - 0.32 * k;
    if (this.pounding) {
      this.pounding = false;
      this.anim.squash = 0.6;
      this.scene.onPound(this.x, this.y);
    } else if (impact > 250) {
      this.scene.fx.landDust(this.x, this.y, k);
      sound.sfx('land', { vol: 0.4 + k * 0.6 });
    }
  }

  hurt(fromX) {
    if (this.invuln > 0 || this.dashT >= 0 || this.dashSafe > 0 || this.dead || this.won) return false;
    this.hearts -= 1;
    this.invuln = 1.4; this.hurtT = 0.35;
    const dir = Math.sign(this.x - fromX) || -this.facing;
    this.vx = dir * 330; this.vy = -560; this.onGround = false; this.gliding = false; this.pounding = false; this.punchT = -1; this.dashT = -1;
    sound.sfx('hurt');
    if (this.hearts <= 0) this.die();
    return true;
  }

  die() {
    if (this.dead) return;
    this.dead = true; this.deadT = 0; this.vx = 0; this.vy = 0; this.dashT = -1;
    sound.loop('glide', false); sound.loop('wallslide', false);
    sound.sfx('death');
  }

  // Punch hitbox in world coords (or null when not active)
  punchBox() {
    if (this.punchT < 0) return null;
    if (this.punchKind === 'bow') return null;
    if (this.punchKind === 'blade') {       // a wide sweeping cut
      if (this.punchT < 0.05 || this.punchT > 0.27) return null;
      if (this.punchUp) return { x: this.x - 40, y: this.y - 124, w: 80, h: 84 };
      return { x: this.facing > 0 ? this.x - 10 : this.x - 96, y: this.y - 76, w: 106, h: 78 };
    }
    if (this.punchT < 0.03 || this.punchT > 0.24) return null;
    if (this.punchUp) return { x: this.x - 24, y: this.y - 104, w: 48, h: 66 };
    return { x: this.facing > 0 ? this.x + 2 : this.x - 62, y: this.y - 52, w: 60, h: 44 };
  }
  get attackDamage() { return this.punchKind === 'blade' ? 2 : 1; }
  box() { return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h }; }

  // ---- once per frame: animation + tail ----
  animate(dt) {
    const A = this.anim;
    A.time += dt;
    let state;
    if (this.dead || this.hurtT > 0) state = 'hurt';
    else if (this.won) state = this.onGround ? 'win' : 'jump';
    else if (this.dashT >= 0) state = 'dash';
    else if (this.swim && !this.onGround) state = 'swim';
    else if (this.pounding) state = 'pound';
    else if (this.wallSliding) state = 'wall';
    else if (this.gliding) state = 'glide';
    else if (!this.onGround) state = this.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(this.vx) > 25) state = (this.moveX !== 0 && Math.sign(this.moveX) !== Math.sign(this.vx) && Math.abs(this.vx) > 200) ? 'skid' : 'run';
    else state = 'idle';
    A.state = state;      // (a punch while running keeps the legs running; only the upper body swings)

    const speed = Math.abs(this.vx);
    if (state === 'run') {
      const prev = A.runPhase;
      A.runPhase += (8.5 + speed / 40) * dt;       // about 5.5 steps a second at a run: quick, but the legs can be read
      if (Math.floor(prev / Math.PI) !== Math.floor(A.runPhase / Math.PI)) {
        sound.sfx('step', { vol: 0.5 + speed / 900 });
        if (speed > 300) this.scene.fx.stepDust(this.x - this.facing * 8, this.y, this.sprint);
      }
    }
    if (state === 'skid' && Math.random() < 0.5) this.scene.fx.stepDust(this.x + this.facing * 10, this.y, false);
    A.speedK = clamp(speed / PHYS.runMax, 0.35, 1.25);
    A.bob = state === 'run' ? -Math.abs(Math.sin(A.runPhase)) * 2.6 : state === 'idle' ? Math.sin(A.time * 2.6) * 0.6 : 0;
    // squash spring
    A.squashV += (1 - A.squash) * 320 * dt;
    A.squashV *= Math.exp(-15 * dt);
    A.squash += A.squashV * dt;
    // lean
    let lean = 0;
    if (this.onGround && state === 'run') lean = (this.vx / PHYS.runMax) * 0.1 * this.facing + (this.sprint ? 0.1 : 0);
    else if (!this.onGround && !this.wallSliding) lean = clamp(this.vx / PHYS.runMax, -1, 1) * 0.06 * this.facing;
    if (state === 'skid') lean = -0.18;
    if (state === 'dash') lean = 0.46;
    A.lean = damp(A.lean, lean, 12, dt);
    // blink
    A.blinkT -= dt;
    if (A.blinkT < 0) { A.blink = 1; if (A.blinkT < -0.11) { A.blinkT = 1.6 + Math.random() * 3; A.blink = 0; } } else A.blink = 0;
    // glide amount
    this.glideAmt = damp(this.glideAmt, this.gliding ? 1 : 0, 16, dt);
    sound.loop('glide', this.gliding, { vol: 0.5 });
    // tail
    this.updateTail(dt, state);
  }

  updateTail(dt, state) {
    const f = this.facing, t = this.anim.time;
    const n = this.tail.length;
    const sway = Math.sin(t * 2.2) * 3;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      let lx, ly;
      // Moya's leaf cape: the chain starts at the back of the neck and trails behind
      switch (state) {
        case 'run': lx = -5 - u * (this.sprint ? 44 : 38); ly = -38 + u * (this.sprint ? 4 : 9) + Math.sin(u * 4 - t * 14) * 4 * u; break;
        case 'skid': lx = -5 + u * 16; ly = -38 + u * 22; break;
        case 'dash': lx = -5 - u * 48; ly = -38 + u * 3; break;
        case 'swim': lx = -5 - u * 40; ly = -40 - u * 4 + Math.sin(u * 4 - t * 5) * 5 * u; break;
        case 'jump': lx = -5 - u * 16; ly = -38 + u * 32 - Math.sin(u * 3) * 4; break;
        case 'fall': lx = -5 - u * 13; ly = -38 - u * 34 + Math.sin(t * 18 + u * 3) * 3 * u; break;
        case 'glide': lx = -5 - u * 44; ly = -40 - u * 6 + Math.sin(u * 5 - t * 10) * 3 * u; break;
        case 'wall': lx = -5 - u * 5; ly = -38 + u * 34; break;
        case 'pound': lx = -4 - u * 4; ly = -38 - u * 42; break;
        case 'hurt': lx = -5 - u * 26; ly = -38 - u * 16 + Math.sin(t * 30) * 4 * u; break;
        default: lx = -5 - u * 13 + sway * u; ly = -38 + u * 31 - Math.sin(u * 3.1) * 3;
      }
      const tx = this.x + lx * f, ty = this.y + ly;
      const p = this.tail[i];
      if (i === 0) { p.x = tx; p.y = ty; continue; }
      const k = lerp(34, 11, u);
      p.x = lerp(p.x, tx, 1 - Math.exp(-k * dt));
      p.y = lerp(p.y, ty, 1 - Math.exp(-k * dt));
      // keep segments from over-stretching
      const q = this.tail[i - 1];
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy), maxD = 9;
      if (d > maxD) { p.x = q.x + (dx / d) * maxD; p.y = q.y + (dy / d) * maxD; }
    }
  }

  pose() {
    const A = this.anim;
    let expr = 'smile';
    if (this.dead || this.hurtT > 0) expr = 'hurt';
    else if (this.won) expr = 'happy';
    else if (this.punchT >= 0 || this.pounding) expr = 'focus';
    else if (!this.onGround && (this.vy > 600 || this.vy < -700)) expr = 'open';
    return {
      facing: this.facing, state: A.state, time: A.time, runPhase: A.runPhase, speedK: A.speedK || 1,
      squash: A.squash, lean: A.lean, bob: A.bob, blink: A.blink, expr, sprint: this.sprint && A.state === 'run',
      punch: this.punchT >= 0 ? this.punchT / (this.punchDur || PHYS.punchTime) : -1, punchUp: this.punchUp,
      glide: this.glideAmt, lookY: clamp(this.vy / 900, -1, 1) * 1.2,
      swimTilt: this.swim ? clamp(this.vy / 260, -1, 1) : 0, stroke: this.strokeT || 0,
      weapon: this.weapon || 'none', dead: this.dead,
      dash: this.dashT >= 0 ? Math.min(1, this.dashT / DASH.time) : -1,          // progress of the dash, -1 when not dashing
      dashK: this.dashT >= 0 ? Math.min(1, this.dashT / DASH.time) : undefined,   // the same 0..1, the name the hero renderer reads
      tail: this.tail.map((p) => ({ x: p.x - this.x, y: p.y - this.y })),
    };
  }
}
