// Unified input: keyboard, gamepad and on-screen touch buttons -> named actions.
// Call input.poll() once per frame; then read input.down[a], input.pressed[a], input.released[a].
const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'sprint', 'dash', 'pause', 'confirm', 'back'];

const KEYMAP = {
  ArrowLeft: ['left'], KeyA: ['left'],
  ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up', 'jump'], KeyW: ['up', 'jump'],
  ArrowDown: ['down'], KeyS: ['down'],
  Space: ['jump', 'confirm'], KeyZ: ['jump'], KeyK: ['jump'],
  KeyX: ['attack'], KeyJ: ['attack'], KeyC: ['attack'],
  ShiftLeft: ['sprint'], ShiftRight: ['sprint'], KeyL: ['sprint'],
  KeyV: ['dash'], KeyE: ['dash'], KeyI: ['dash'],
  Escape: ['pause', 'back'], KeyP: ['pause'], Backspace: ['back'],
  Enter: ['confirm'], NumpadEnter: ['confirm'],
};

class Input {
  constructor() {
    this.down = {}; this.pressed = {}; this.released = {};
    this.keySrc = {}; this.touchSrc = {}; this.padSrc = {}; this.latch = {};
    this.prev = {};
    this.lastDevice = 'keyboard';
    this.onFirstGesture = null;
    for (const a of ACTIONS) { this.down[a] = this.pressed[a] = this.released[a] = false; this.prev[a] = false; }
  }

  attach(touchRoot) {
    const gesture = () => { if (this.onFirstGesture) this.onFirstGesture(); };
    window.addEventListener('keydown', (e) => {
      const acts = KEYMAP[e.code];
      gesture();
      if (!acts) return;
      e.preventDefault();
      for (const a of acts) { this.keySrc[a] = true; if (!e.repeat) this.latch[a] = true; }
      this.lastDevice = 'keyboard';
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      const acts = KEYMAP[e.code];
      if (!acts) return;
      for (const a of acts) this.keySrc[a] = false;
    });
    window.addEventListener('blur', () => { this.keySrc = {}; this.touchSrc = {}; });
    window.addEventListener('pointerdown', gesture);
    window.addEventListener('touchstart', gesture, { passive: true });

    if (touchRoot) {
      const btns = touchRoot.querySelectorAll('[data-act]');
      btns.forEach((b) => {
        const act = b.dataset.act;
        const on = (e) => { e.preventDefault(); gesture(); this.touchSrc[act] = true; this.latch[act] = true; if (act === 'jump') { this.touchSrc.confirm = true; this.latch.confirm = true; } b.classList.add('on'); this.lastDevice = 'touch'; };
        const off = (e) => { e.preventDefault(); this.touchSrc[act] = false; if (act === 'jump') this.touchSrc.confirm = false; b.classList.remove('on'); };
        b.addEventListener('pointerdown', on);
        b.addEventListener('pointerup', off);
        b.addEventListener('pointercancel', off);
        b.addEventListener('pointerleave', off);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }
  }

  pollPad() {
    this.padSrc = {};
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const b = (i) => p.buttons[i] && p.buttons[i].pressed;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const s = this.padSrc;
      s.left = s.left || b(14) || ax < -0.35;
      s.right = s.right || b(15) || ax > 0.35;
      s.up = s.up || b(12) || ay < -0.5;
      s.down = s.down || b(13) || ay > 0.5;
      s.jump = s.jump || b(0);
      s.attack = s.attack || b(2) || b(1);
      s.sprint = s.sprint || b(5) || b(7) || b(4) || b(6);
      s.dash = s.dash || b(3);
      s.pause = s.pause || b(9);
      s.confirm = s.confirm || b(0) || b(9);
      s.back = s.back || b(1) || b(8);
      if (b(0) || b(1) || b(2) || Math.abs(ax) > 0.35) { this.lastDevice = 'pad'; if (this.onFirstGesture) this.onFirstGesture(); }
    }
  }

  poll() {
    this.pollPad();
    for (const a of ACTIONS) {
      // a latched press counts for one frame even if the key went up before this poll
      const d = !!(this.keySrc[a] || this.touchSrc[a] || this.padSrc[a] || this.latch[a]);
      this.latch[a] = false;
      this.pressed[a] = d && !this.prev[a];
      this.released[a] = !d && this.prev[a];
      this.down[a] = d;
      this.prev[a] = d;
    }
  }

  // Horizontal axis -1..1
  get x() { return (this.down.right ? 1 : 0) - (this.down.left ? 1 : 0); }
  get y() { return (this.down.down ? 1 : 0) - (this.down.up ? 1 : 0); }
}

export const input = new Input();
