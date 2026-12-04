// Headless world for level checks: the real Level + Player code, with movers, crumbling stones,
// bounce pads, breakable blocks and thorns emulated exactly like js/scenes/play.js does.
globalThis.window = globalThis.window || {};
try { Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 0 }, configurable: true }); } catch (e) { /* ok */ }
globalThis.screen = { width: 1920, height: 1080 }; globalThis.location = { search: '' };
const R = new URL('../../js/', import.meta.url).href;
export const { Level, T } = await import(R + 'game/level.js');
export const { LEVELS } = await import(R + 'game/levels.js');
export const { Player, PHYS } = await import(R + 'game/player.js');
const { input } = await import(R + 'engine/input.js');

const ACTS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'sprint'];
const noop = () => {};
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function makeWorld(id) {
  const def = LEVELS[id], level = new Level(def);
  const W = { def, level, movers: [], crumbles: [], blocks: [], pads: [], time: 0, hurts: 0, fell: false, prev: {}, padHits: 0 };
  for (const s of level.spawns) {
    const bx = s.tx * T, by = s.ty * T;
    if (s.type === 'crumble') W.crumbles.push({ x: bx, y: by, tx: s.tx, ty: s.ty, solid: level.addSolid({ x: bx, y: by, w: T, h: 24, oneWay: false }), state: 'idle', t: 0 });
    if (s.type === 'moverH' || s.type === 'moverV') W.movers.push({ baseX: bx, baseY: by, tx: s.tx, ty: s.ty, solid: level.addSolid({ x: bx, y: by, w: 144, h: 24, oneWay: true }), axis: s.type === 'moverH' ? 'x' : 'y', range: 4 * T, speed: 1.1, t: 0 });
    if (s.type === 'breakable') W.blocks.push({ x: bx, y: by, tx: s.tx, ty: s.ty, solid: level.addSolid({ x: bx, y: by, w: T, h: T, oneWay: false }), broken: false });
    if (s.type === 'spring') W.pads.push({ x: s.x, y: (s.ty + 1) * T, tx: s.tx });
  }
  const scene = { fx: new Proxy({}, { get: () => noop }), onPound: noop };
  const st = level.start;
  const p = W.p = new Player(scene, st.x, (st.ty + 1) * T);

  W.step = (cur = {}) => {
    for (const a of ACTS) { input.down[a] = !!cur[a]; input.pressed[a] = !!cur[a] && !W.prev[a]; input.released[a] = !cur[a] && !!W.prev[a]; }
    W.prev = cur;
    p.control();
    for (let i = 0; i < 2; i++) {
      for (const m of W.movers) {
        m.t += 1 / 120;
        const k = (1 - Math.cos(m.t * m.speed)) / 2, nx = m.axis === 'x' ? m.baseX + k * m.range : m.baseX, ny = m.axis === 'y' ? m.baseY - k * m.range : m.baseY;
        m.solid.dx = nx - m.solid.x; m.solid.dy = ny - m.solid.y; m.solid.x = nx; m.solid.y = ny;
      }
      p.step(1 / 120, level);
    }
    for (const m of W.movers) { m.solid.dx = 0; m.solid.dy = 0; }
    const dt = 1 / 60, pb = p.box(), pk = p.punchBox();
    for (const pd of W.pads) if (p.vy >= 0 && Math.abs(p.x - pd.x) < 38 && p.y >= pd.y - 34 && p.y <= pd.y + 6) { p.launch(def.padV || PHYS.pad); p.y = Math.min(p.y, pd.y - 30); W.padHits++; W.lastPad = pd; }
    for (const bl of W.blocks) if (!bl.broken && pk && overlap(pk, { x: bl.x, y: bl.y, w: T, h: T })) { bl.broken = true; bl.solid.active = false; }
    for (const c of W.crumbles) {
      if (c.state === 'idle') { if (p.onGround && p.ground === c.solid) { c.state = 'shake'; c.t = 0; } }
      else if (c.state === 'shake') { c.t += dt; if (c.t > 0.45) { c.state = 'fall'; c.t = 0; c.solid.active = false; } }
      else if (c.state === 'fall') { c.t += dt; if (c.t > 3 && !overlap(pb, { x: c.x, y: c.y, w: T, h: 24 })) { c.state = 'idle'; c.solid.active = true; } }
    }
    if (level.touchesThorns(p)) { if (p.hurt(p.x + p.facing * 10)) W.hurts++; p.vy = -760; p.onGround = false; p.ground = null; }
    if (p.y > level.h + 140) W.fell = true;
    W.time += dt;
  };

  // full copy of everything that changes, so a plan can be tried and undone
  W.snap = () => ({
    p: { ...p, anim: { ...p.anim }, tail: p.tail.map((q) => ({ ...q })), punchHits: new Set(p.punchHits) },
    movers: W.movers.map((m) => [m.t, m.solid.x, m.solid.y]), crumbles: W.crumbles.map((c) => [c.state, c.t, c.solid.active]),
    blocks: W.blocks.map((b) => [b.broken, b.solid.active]), time: W.time, hurts: W.hurts, fell: W.fell, prev: { ...W.prev }, padHits: W.padHits, lastPad: W.lastPad,
  });
  W.restore = (s) => {
    Object.assign(p, s.p); p.anim = { ...s.p.anim }; p.tail = s.p.tail.map((q) => ({ ...q })); p.punchHits = new Set(s.p.punchHits);
    W.movers.forEach((m, i) => { [m.t, m.solid.x, m.solid.y] = s.movers[i]; m.solid.dx = 0; m.solid.dy = 0; });
    W.crumbles.forEach((c, i) => { [c.state, c.t, c.solid.active] = s.crumbles[i]; });
    W.blocks.forEach((b, i) => { [b.broken, b.solid.active] = s.blocks[i]; });
    W.time = s.time; W.hurts = s.hurts; W.fell = s.fell; W.prev = { ...s.prev }; W.padHits = s.padHits; W.lastPad = s.lastPad;
  };
  return W;
}
