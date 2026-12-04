// Level objects: collectibles, captives, enemies, pads, checkpoints, platforms, signs, goal.
import { T } from './level.js';
import { bimg, bsprite, texMeta, view } from '../engine/view.js';
import { sound } from './sound.js';

export function spawnEntities(scene, level) {
  const E = {
    acorns: [], gems: [], hearts: [], jars: [], enemies: [], pads: [], flags: [], signs: [],
    blocks: [], crumbles: [], movers: [], waterfalls: [], goal: null, total: 0,
  };
  const still = !!level.def.still;
  for (const s of level.spawns) {
    const x = s.x, y = s.y, groundY = (s.ty + 1) * T;
    switch (s.type) {
      case 'glimmer': {
        const img = bimg(scene, x, y, 'acorn').setDepth(30);
        E.acorns.push({ x, y, img, phase: (x * 0.013) % 6.28, taken: false });
        E.total++;
        break;
      }
      case 'gem': { const img = bimg(scene, x, y, 'gem').setDepth(30); E.gems.push({ x, y, img, phase: x * 0.01, taken: false }); break; }
      case 'heart': { const img = bimg(scene, x, y, 'heart').setDepth(30); E.hearts.push({ x, y, img, phase: x * 0.01, taken: false }); break; }
      case 'jar': {
        const hookY = s.ty * T;
        const ms = texMeta('chain').s;
        // the chain reaches up to the first solid tile above (or off into the sky)
        let top = s.ty - 1;
        while (top >= 0 && !level.isSolid(s.tx, top) && !level.isOneWay(s.tx, top)) top--;
        const chainLen = top >= 0 ? hookY - (top + 1) * T + 6 : 700;
        const chain = scene.add.tileSprite(x, hookY + 2, 10 * ms, chainLen * ms, 'chain').setOrigin(0.5, 1).setScale(1 / ms).setDepth(9);
        const img = bimg(scene, x, hookY, 'jar').setDepth(15);
        E.jars.push({ x, y: hookY, img, chain, broken: false, phase: x * 0.02 });
        break;
      }
      case 'walker': E.enemies.push(makeEnemy(scene, 'blinker', x, groundY, { still })); break;
      case 'spiky': E.enemies.push(makeEnemy(scene, 'gobbler', x, groundY, { still })); break;
      case 'flyer': E.enemies.push(makeEnemy(scene, 'whirlie', x, y, { axis: 'x', still })); break;
      case 'flyerV': E.enemies.push(makeEnemy(scene, 'whirlie', x, y, { axis: 'y', still })); break;
      case 'urchin': E.enemies.push(makeEnemy(scene, 'urchin', x, y, {})); break;
      case 'jelly': E.enemies.push(makeEnemy(scene, 'jelly', x, y, { axis: 'y' })); break;
      case 'spring': {
        const glow = bimg(scene, x, groundY - 16, 'glowCyan').setDepth(17).setBlendMode('ADD');
        glow.setScale(glow.baseScale * 2.6, glow.baseScale * 1.5);
        const sp = bsprite(scene, x, groundY, 'pad').setDepth(18);
        E.pads.push({ x, y: groundY, sprite: sp, glow, t: 0 });
        break;
      }
      case 'checkpoint': {
        const sp = bsprite(scene, x, groundY, 'flag').setDepth(18);
        E.flags.push({ x, y: groundY, sprite: sp, on: false });
        break;
      }
      case 'goal': {
        const glow = bimg(scene, x, groundY - 140, 'glowGold').setDepth(16).setBlendMode('ADD');
        glow.setScale(glow.baseScale * 4.2).setAlpha(0.65);
        const img = bimg(scene, x, groundY, 'gate').setDepth(17);
        E.goal = { x, y: groundY, img, glow, reached: false };
        break;
      }
      case 'sign': {
        const img = bimg(scene, x, groundY, 'sign').setDepth(16);
        const txt = typeof s.text === 'string' ? s.text : (view.isTouch ? s.text.t : s.text.k);
        // a carved-wood speech panel: rounded dark board, gold rim, cream lettering
        const words = scene.add.text(0, 0, txt, {
          fontFamily: 'Nunito, Fredoka, sans-serif', fontSize: '21px', fontStyle: '800', color: '#fff3d2', align: 'center',
          wordWrap: { width: 310 }, lineSpacing: 3,
        }).setOrigin(0.5, 0.5).setResolution(2);
        const bw = words.width + 36, bh = words.height + 24;
        const board = scene.add.graphics();
        board.fillStyle(0x1e120c, 0.55); board.fillRoundedRect(-bw / 2 + 3, -bh / 2 + 5, bw, bh, 16);
        board.fillStyle(0xe2b25c, 1); board.fillRoundedRect(-bw / 2 - 3, -bh / 2 - 3, bw + 6, bh + 6, 18);
        board.fillStyle(0x5a3620, 1); board.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 15);
        board.fillStyle(0x7a4c2c, 1); board.fillRoundedRect(-bw / 2 + 4, -bh / 2 + 4, bw - 8, bh * 0.42, 11);
        board.fillStyle(0x5a3620, 1); board.fillTriangle(-10, bh / 2 - 1, 10, bh / 2 - 1, 0, bh / 2 + 12);
        const label = scene.add.container(x, groundY - 150, [board, words]).setDepth(70).setAlpha(0);
        label.boardH = bh;
        const icon = scene.add.text(x, groundY - 79, '!', { fontFamily: 'Lilita One', fontSize: '30px', color: '#ffe36a', stroke: '#5a3a1a', strokeThickness: 6 }).setOrigin(0.5).setDepth(17).setResolution(2);
        E.signs.push({ x, y: groundY, img, label, icon, shown: 0 });
        break;
      }
      case 'breakable': {
        const bx = s.tx * T, by = s.ty * T;
        const solid = level.addSolid({ x: bx, y: by, w: T, h: T, oneWay: false });
        const img = bimg(scene, bx, by, 'breakable').setDepth(12);
        E.blocks.push({ x: bx, y: by, solid, img, broken: false });
        break;
      }
      case 'crumble': {
        const bx = s.tx * T, by = s.ty * T;
        const solid = level.addSolid({ x: bx, y: by, w: T, h: 24, oneWay: false });
        const img = bimg(scene, bx, by, 'crumble').setDepth(12);
        E.crumbles.push({ x: bx, y: by, solid, img, state: 'idle', t: 0 });
        break;
      }
      case 'moverH': case 'moverV': {
        const bx = s.tx * T, by = s.ty * T;
        const solid = level.addSolid({ x: bx, y: by, w: 144, h: 24, oneWay: true });
        const img = bimg(scene, bx, by, 'mover').setDepth(12);
        E.movers.push({ baseX: bx, baseY: by, solid, img, axis: s.type === 'moverH' ? 'x' : 'y', range: s.type === 'moverH' ? 4 * T : 4 * T, speed: 1.1, t: 0 });
        break;
      }
      case 'waterfall': {
        const top = s.ty * T;
        const h = level.h + 400 - top;
        const ws = texMeta('waterfall').s;
        const ts = scene.add.tileSprite(x, top, 64 * ws, h * ws, 'waterfall').setOrigin(0.5, 0).setScale(1 / ws).setDepth(-8).setAlpha(0.92);
        const mist = bimg(scene, x, top + 6, 'glowWhite').setDepth(-7).setAlpha(0.7);
        mist.setScale(mist.baseScale * 2.2, mist.baseScale * 1.1);
        E.waterfalls.push({ ts, mist });
        break;
      }
      default: break;
    }
  }
  return E;
}

function makeEnemy(scene, kind, x, y, opts = {}) {
  const key = kind;
  const sp = bsprite(scene, x, y, key).setDepth(32);
  const e = { kind, x, y, vx: -1, vy: 0, alive: true, dying: 0, sprite: sp, t: Math.random() * 6, dist: 0, onGround: true };
  if (kind === 'blinker') { e.w = 40; e.h = 40; e.speed = 72; e.spiky = false; }
  if (kind === 'gobbler') { e.w = 50; e.h = 54; e.speed = 52; e.spiky = true; }
  if (kind === 'whirlie') {
    e.w = 34; e.h = 34; e.flying = true; e.spiky = false;
    e.baseX = x; e.baseY = y; e.axis = opts.axis || 'x'; e.range = opts.still ? 0 : 110;
  }
  if (kind === 'urchin') { e.w = 36; e.h = 36; e.flying = true; e.spiky = true; e.baseX = x; e.baseY = y; e.axis = 'x'; e.range = 0; e.frames = 3; e.fps = 3; e.sway = 0.25; }
  if (kind === 'jelly') { e.w = 34; e.h = 38; e.flying = true; e.spiky = false; e.baseX = x; e.baseY = y; e.axis = 'y'; e.range = 96; e.frames = 3; e.fps = 4; e.rate = 0.7; e.sway = 0.6; }
  if (opts.still) e.speed = 0;
  e.vx = -e.speed || 0;
  return e;
}

export function enemyBox(e) {
  if (e.flying) return { x: e.x - e.w / 2, y: e.y - e.h / 2, w: e.w, h: e.h };
  return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
}

export function updateEnemy(e, dt, level) {
  e.t += dt;
  const sp = e.sprite;
  if (!e.alive) {
    e.dying += dt;
    if (e.launched) {
      e.vy += 1800 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
      sp.rotation += e.spin * dt;
    }
    sp.x = e.x; sp.y = e.flying ? e.y + 0 : e.y;
    return;
  }
  if (e.flying) {
    const rate = 0.95 * (e.rate || 1), k = Math.sin(e.t * rate), sway = e.sway === undefined ? 1 : e.sway;
    if (e.axis === 'x') { e.x = e.baseX + k * e.range; e.y = e.baseY + Math.sin(e.t * 2.4) * 12 * sway; }
    else { e.y = e.baseY + k * e.range; e.x = e.baseX + Math.sin(e.t * 2.1) * 10 * sway; }
    sp.setFrame(Math.floor(e.t * (e.fps || 30)) % (e.frames || 3));
    sp.setFlipX(Math.cos(e.t * rate) < 0 && e.axis === 'x' && e.range > 0);
    sp.x = e.x; sp.y = e.y;
    return;
  }
  // walker
  e.vy += 2400 * dt;
  if (e.vy > 900) e.vy = 900;
  const body = { x: e.x, y: e.y, w: e.w - 6, h: e.h };
  const hx = level.moveX(body, e.vx * dt);
  if (hx) e.vx = -e.vx;
  const hy = level.moveY(body, e.vy * dt);
  if (hy && e.vy > 0) { e.vy = 0; e.onGround = true; }
  e.x = body.x; e.y = body.y;
  // turn at ledges
  if (e.onGround) {
    const ahead = e.x + Math.sign(e.vx) * (e.w / 2 + 4);
    if (!level.groundAt(ahead, e.y)) e.vx = -e.vx;
  }
  e.dist += Math.abs(e.vx) * dt;
  const frames = e.kind === 'gobbler' ? 4 : 4;
  sp.setFrame(Math.floor(e.dist / 9) % frames);
  sp.setFlipX(e.vx < 0);
  sp.x = e.x; sp.y = e.y;
}

export function killEnemy(scene, e, how, dir) {
  e.alive = false; e.dying = 0;
  if (how === 'stomp' && e.kind === 'blinker') {
    e.sprite.setFrame(4);
    sound.sfx('stomp');
    scene.time.delayedCall(260, () => { scene.fx.pop(e.x, e.y - 14); sound.sfx('pop'); e.sprite.destroy(); e.gone = true; });
  } else {
    e.launched = true; e.vx = dir * 520; e.vy = -620; e.spin = dir * 14;
    sound.sfx('hit');
    scene.time.delayedCall(420, () => { scene.fx.pop(e.x, e.y - 10); sound.sfx('pop'); e.sprite.destroy(); e.gone = true; });
  }
}

export function updateMover(m, dt) {
  m.t += dt;
  const k = (1 - Math.cos(m.t * m.speed)) / 2;
  const nx = m.axis === 'x' ? m.baseX + k * m.range : m.baseX;
  const ny = m.axis === 'y' ? m.baseY - k * m.range : m.baseY;
  m.solid.dx = nx - m.solid.x; m.solid.dy = ny - m.solid.y;
  m.solid.x = nx; m.solid.y = ny;
  m.img.x = nx; m.img.y = ny;
}
