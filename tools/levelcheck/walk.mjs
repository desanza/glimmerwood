// Walk a level's main path in the headless world with a look-ahead bot.
// For every leg it tries a grid of simple plans (jump length, how long to hold right, glide or not)
// in a copy of the world, and commits one that lands on the leg's target without getting hurt.
// It reports how many of the tried plans worked (a rough "how forgiving is this jump" number).
import { makeWorld, T } from './world.mjs';

const id = process.argv[2] || 'groove';
const W = makeWorld(id), p = W.p, L = W.level;
const tile = (x0, x1, row) => ({ t: 'tile', x0, x1, row });
const crum = (x0, x1, row) => ({ t: 'solids', x0, fragile: true, list: W.crumbles.filter((c) => c.ty === row && c.tx >= x0 && c.tx <= x1).map((c) => c.solid) });
const mov = (tx, ty) => ({ t: 'solids', x0: tx, list: W.movers.filter((m) => m.tx === tx && m.ty === ty).map((m) => m.solid) });
const on = (tg) => {
  if (!p.onGround) return false;
  if (tg.t === 'tile') return p.ground === 'tile' && Math.abs(p.y - tg.row * T) < 1 && p.x >= tg.x0 * T && p.x <= (tg.x1 + 1) * T;
  if (tg.t === 'solids') return tg.list.includes(p.ground);
  return false;
};

const LEGS = {
  groove: [
    ['stone step', tile(19, 21, 18)], ['meadow', tile(22, 37, 20)], ['first pit', tile(41, 47, 20)],
    ['tunnel thorns 1', tile(50, 52, 20)], ['tunnel thorns 2', tile(55, 56, 20)], ['tunnel thorns 3', tile(58, 63, 20)],
    ['crumbling stones', crum(66, 68, 19)], ['ferry 1', mov(70, 18)], ['crumbling trio', crum(80, 82, 17)], ['lift', mov(85, 18)],
    ['island', tile(91, 93, 14)], ['ferry 2', mov(95, 14)], ['far ground', tile(102, 108, 20)],
    ['trunk shaft', { t: 'shaft', a: 111, b: 113, top: 5 }], ['trunk top', tile(114, 118, 5)], ['plank bridge', tile(119, 127, 5)],
    ['pad island 1', tile(130, 135, 11)],
    ['three-pad chain', { t: 'chain', to: tile(152, 164, 20) }],
    ['root thorns 1', tile(170, 172, 20)], ['root thorns 2', tile(175, 179, 20)],
    ['breakable wall', { t: 'punch', x: 181.5 }], ['to the lifts', { t: 'reach', x: 204.2 }],
    ['lift 1', mov(207, 18)], ['lift 2', mov(212, 15)], ['cliff', tile(217, 220, 11)], ['over the low block', tile(222, 226, 11)],
    ['stair 1', crum(230, 231, 9)], ['stair 2', crum(235, 236, 7)], ['stair bridge', crum(240, 244, 7)], ['plateau', tile(248, 253, 12)], ['over the low block 2', tile(255, 278, 12)],
    ['pad -> cracked stones', { t: 'pad', to: crum(268, 271, 6) }], ['high ledge', tile(274, 281, 5)],
    ['long glide', { ...tile(300, 321, 20), long: true }], ['gate', { t: 'reach', x: 315 }],
  ],
};
LEGS.side_logs = [['log 1 (3 rows up)', tile(60, 61, 17)], ['log 2 (3 rows up)', tile(62, 63, 14)]];
LEGS.side_chimney = [['chimney to jar 3', { t: 'shaft', a: 189, b: 191, top: 10 }]];
const legs = LEGS[process.env.LEGSET || id];
const out = [];

function runPlan(plan, tg, maxF = plan.long ? 900 : 300) {
  // returns true when the plan lands on tg; leaves the world in the end state
  let g = 0;
  const h0 = W.hurts;
  for (let f = 0; f < maxF; f++) {
    const cur = { right: f < plan.R };
    if (plan.jump && f < plan.H) cur.jump = true;
    if (plan.glide) { if (g === 0 && f >= (plan.jump ? plan.H : 0) && !p.onGround && p.vy > 30) g = 1; else if (g === 1) { g = 2; } if (g >= 2 && (!plan.gl || g - 2 < plan.gl)) cur.jump = true; if (g >= 2) g++; }
    W.step(cur);
    if (W.fell || W.hurts > h0) return false;
    if (f > 2 && p.onGround) return on(tg);
  }
  return false;
}
const JUMPS = [], AIR = [];
for (const H of [5, 9, 13, 18, 24, 34]) for (const R of [999, 30, 18, 8]) for (const glide of [false, true]) JUMPS.push({ jump: true, H, R, glide });
for (const R of [999, 60, 45, 34, 26, 18, 10, 0]) for (const glide of [false, true]) AIR.push({ jump: false, H: 0, R, glide });
const LONG = [];
for (const H of [9, 34]) for (const gl of [20, 40, 60, 80, 100, 130, 160, 200, 260, 330]) LONG.push({ jump: true, H, R: 999, glide: true, gl, long: true });
const QUICK = [{ jump: true, H: 8, R: 999, glide: false }, { jump: true, H: 16, R: 999, glide: false }, { jump: true, H: 34, R: 999, glide: false }, { jump: true, H: 34, R: 999, glide: true }];

// can the next target be reached soon after landing on a fragile one?
function followUp(next) {
  if (!next || (next.t !== 'tile' && next.t !== 'solids')) return true;
  const base = W.snap();
  for (let wait = 0; wait < 26; wait += 2) {
    W.restore(base);
    let ok = true;
    for (let i = 0; i < wait; i++) { W.step({ right: L.groundAt(p.x + 16, p.y) }); if (W.fell || !p.onGround) { ok = false; break; } }
    if (!ok) break;
    const s2 = W.snap();
    for (const q of QUICK) { W.restore(s2); if (runPlan(q, next)) { W.restore(base); return true; } }
  }
  W.restore(base);
  return false;
}

function search(plans, tg, next) {
  const base = W.snap();
  let good = 0, pick = null;
  for (const pl of plans) {
    W.restore(base);
    if (runPlan(pl, tg) && (!tg.fragile || followUp(next))) { good++; if (!pick || (pl.R === 999 && pick.R !== 999)) pick = pl; }
  }
  W.restore(base);
  return { good, pick };
}

const floorAhead = () => {
  const m = W.movers.find((q) => q.solid === p.ground);
  if (m) return p.x < m.solid.x + m.solid.w - 16;
  return L.groundAt(p.x + 16, p.y) && !L.isThorn(Math.floor((p.x + 24) / T), Math.floor((p.y - 1) / T)) && !L.isThorn(Math.floor((p.x + 14) / T), Math.floor((p.y - 1) / T));
};

let failed = null;
const FROM = +process.env.FROM || 0, WAIT = +process.env.WAIT || 0;
const legX = (tg) => (tg.t === 'tile' ? tg.x0 : tg.t === 'solids' ? tg.x0 : tg.t === 'shaft' ? tg.a : tg.to ? legX(tg.to) : tg.x);
let li0 = 0;
if (FROM) {
  const cp = L.spawns.find((q) => q.type === 'checkpoint' && q.tx === FROM);
  if (!cp) throw new Error('no checkpoint at ' + FROM);
  p.x = cp.x + 30; p.y = (cp.ty + 1) * T; p.vx = 0; p.vy = 0;
  while (li0 < legs.length && legX(legs[li0][1]) <= FROM) li0++;
  out.push(`(respawn at the checkpoint at tile ${FROM}, first leg: ${legs[li0][0]})`);
}
if (process.env.START) { const [sx, sr] = process.env.START.split(',').map(Number); p.x = sx * T; p.y = sr * T; p.vx = 0; p.vy = 0; }
for (let i = 0; i < WAIT; i++) W.step({});
for (let li = li0; li < legs.length && !failed; li++) {
  const [name, tg] = legs[li], next = legs[li + 1] && legs[li + 1][1], t0 = W.time, h0 = W.hurts;
  let best = 0, frames = 0, note = '';
  const fail = (why) => { failed = `${name}: ${why} at tile ${(p.x / T).toFixed(1)}, row ${(p.y / T).toFixed(1)}`; };
  if (tg.t === 'reach') {
    while (p.x < tg.x * T) { W.step({ right: true }); if (++frames > 1500 || W.fell) { fail('could not walk there'); break; } }
  } else if (tg.t === 'punch') {
    let cool = 0;
    while (p.x < tg.x * T) {
      const blocked = Math.abs(p.vx) < 5 && W.blocks.some((b) => !b.broken && b.x - p.x > 0 && b.x - p.x < 60);
      const cur = { right: true };
      if (blocked && cool-- <= 0) { cur.attack = true; cool = 22; }
      W.step(cur);
      if (++frames > 1500 || W.fell) { fail('could not break through'); break; }
    }
    note = `${W.blocks.filter((b) => b.broken).length} blocks broken`;
  } else if (tg.t === 'shaft') {
    let phase = 'walk', dir = 1, lastHeld = false, cool = 0, kicks = 0;
    const k = (d, j) => { lastHeld = j; return { left: d < 0, right: d > 0, jump: j }; };
    for (;;) {
      let cur;
      if (phase === 'walk') { if (p.x > (tg.b - 0.9) * T) { phase = 'climb'; cur = k(1, true); } else cur = k(1, false); }
      else {
        cool--;
        if (p.y < tg.top * T - 2) cur = k(dir, p.vy < 0);
        else if (!p.onGround && cool <= 0 && p.touchingWall(L, dir)) { if (lastHeld) cur = k(dir, false); else { kicks++; cool = 8; dir = -dir; cur = k(dir, true); } }
        else cur = k(dir, p.onGround ? !lastHeld : p.vy < 0);
      }
      W.step(cur);
      if (p.onGround && p.y <= tg.top * T + 1 && phase === 'climb') break;
      if (++frames > 2400 || W.fell) { fail('did not get out of the shaft'); break; }
    }
    note = `${kicks} wall kicks`;
  } else if (tg.t === 'chain') {
    // hold right from wherever we stand: the pads should pass the player along to the target
    const n0 = W.padHits, base = W.snap(), res = [];
    const nearPad = () => W.pads.filter((q) => Math.abs(q.y - p.y) < 40).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    const go = (pre) => {
      W.restore(base);
      if (pre) {
        const pd = nearPad();
        p.x = pd.x - 62; p.vx = 0;                       // a standing start right next to the pad
        for (let i = 0; i < 20; i++) W.step({});
        if (W.padHits !== n0) return 'test start slid onto the pad';
      } else { const pd = nearPad(); p.x = pd.x - 100; p.vx = 0; }   // a short run-up
      for (let f = 0; f < 900; f++) { W.step({ right: true }); if (W.fell || (f > 5 && p.onGround && on(tg.to))) break; if (p.onGround && p.x > (tg.to.x1 + 1) * T) break; }
      return `${on(tg.to) ? 'lands on target' : W.fell ? 'FELL' : 'missed'} after ${W.padHits - n0} bounces at tile ${(p.x / T).toFixed(1)}`;
    };
    res.push('from a standstill: ' + go(1));
    res.push('running on: ' + go(0));
    if (!on(tg.to)) fail('holding right through the pads does not reach the target');
    note = res.join('; ');
  } else if (tg.t === 'pad') {
    const n0 = W.padHits;
    while (W.padHits === n0) { W.step({ right: true }); if (++frames > 900 || W.fell) { fail('never reached the pad'); break; } }
    if (!failed) {
      const r = search(AIR, tg.to, next); best = r.good;   // (of 16 air plans)
      if (!r.pick) fail(`no air plan lands on the target (0 of ${AIR.length})`);
      else { if (!runPlan(r.pick, tg.to)) fail('picked plan failed on replay'); note = `plan: hold right ${r.pick.R === 999 ? 'all the way' : r.pick.R + ' frames'}${r.pick.glide ? ' + glide' : ''}`; }
    }
  } else {
    while (!on(tg)) {
      if (p.onGround) {
        const PL = tg.long ? LONG : JUMPS;
        let r = search(PL, tg, next);
        if (r.pick) {
          // keep going a little to find the moment where the most plans work, then go back to it
          let snapBest = W.snap();
          const fragileSrc = typeof p.ground === 'object' && W.crumbles.some((c) => c.solid === p.ground);
          for (let k = 0; k < (fragileSrc ? 5 : 360); k++) {
            W.step(p.onGround && !floorAhead() && p.vx > 40 ? { left: true } : { right: p.onGround && floorAhead() });
            if (!p.onGround || W.fell || on(tg)) break;
            if (W.movers.length && k % 3) continue;
            const r2 = search(PL, tg, next);
            if (r2.good > r.good) { r = r2; snapBest = W.snap(); } else if (r2.good < r.good - 3 && k > 12 && !W.movers.length) break;
          }
          W.restore(snapBest);
          best = r.good;
          if (!runPlan(r.pick, tg)) { fail('picked plan failed on replay'); break; }
          note = `jump held ${r.pick.H} frames${r.pick.R !== 999 ? ', right for ' + r.pick.R : ''}${r.pick.glide ? ' + glide' + (r.pick.gl ? ' for ' + r.pick.gl + ' frames' : '') : ''}`;
          break;
        }
      }
      W.step(p.onGround && !floorAhead() && p.vx > 40 ? { left: true } : { right: p.onGround && floorAhead() });
      if (on(tg)) { note = note || 'walked'; break; }
      if (++frames > 1100 || W.fell) { fail(W.fell ? 'fell' : 'no plan found in time'); break; }
    }
  }
  out.push(`${String(li + 1).padStart(2)}. ${name.padEnd(24)} ${failed ? 'FAILED' : 'ok'}  ${best ? `(${best} of ${tg.t === 'pad' ? AIR.length : tg.long ? LONG.length : JUMPS.length} plans work) ` : ''}${note}  [${(W.time - t0).toFixed(1)} s${W.hurts > h0 ? ', hurt ' + (W.hurts - h0) : ''}]`);
}
console.log(out.join('\n'));
console.log(failed ? `\nSTOPPED: ${failed}` : `\nFINISHED the main path in ${W.time.toFixed(1)} s of game time, ${W.hurts} hits taken, ${W.padHits} pad bounces.`);
