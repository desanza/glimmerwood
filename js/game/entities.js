// Level objects: collectibles, captives, enemies, pads, checkpoints, platforms, signs, goal.
import { T } from './level.js';
import { bimg, bsprite, texMeta, view } from '../engine/view.js';
import { sound } from './sound.js';

export function spawnEntities(scene, level) {
  const E = {
    acorns: [], gems: [], hearts: [], jars: [], enemies: [], pads: [], flags: [], signs: [],
    blocks: [], crumbles: [], movers: [], waterfalls: [], weapons: [], goal: null, total: 0,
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
      case 'skeleton': E.enemies.push(makeEnemy(scene, 'skeleton', x, groundY, { key: scene.textures.exists('skeleton3d') ? 'skeleton3d' : 'skeleton' })); break;
      case 'skeletonW': E.enemies.push(makeEnemy(scene, 'skeletonW', x, groundY, { key: scene.textures.exists('skeletonW3d') ? 'skeletonW3d' : 'skeleton' })); break;
      case 'mage': E.enemies.push(makeEnemy(scene, 'mage', x, groundY, { key: scene.textures.exists('skeletonM3d') ? 'skeletonM3d' : 'skeleton' })); break;
      case 'jellyH': E.enemies.push(makeEnemy(scene, 'jelly', x, y, { axis: 'x' })); break;
      case 'urchinV': E.enemies.push(makeEnemy(scene, 'urchin', x, y, { axis: 'y', range: 78 })); break;
      case 'boss': E.enemies.push(makeEnemy(scene, 'boss', x, groundY, { key: scene.textures.exists('boss3d') ? 'boss3d' : scene.textures.exists('skeletonW3d') ? 'skeletonW3d' : 'skeleton' })); break;
      case 'blade': case 'bow': {
        const glow = bimg(scene, x, y, s.type === 'blade' ? 'glowCyan' : 'glowOrange').setDepth(29).setBlendMode('ADD');
        glow.setScale(glow.baseScale * 1.9);
        const img = bimg(scene, x, y, s.type === 'blade' ? 'wpn_blade' : 'wpn_bow').setDepth(30);
        E.weapons.push({ x, y, img, glow, kind: s.type, taken: false, phase: x * 0.01 });
        break;
      }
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
  const key = opts.key || kind;
  const sp = bsprite(scene, x, y, key).setDepth(32);
  const e = { kind, x, y, vx: -1, vy: 0, alive: true, dying: 0, sprite: sp, t: Math.random() * 6, dist: 0, onGround: true };
  if (kind === 'blinker') { e.w = 40; e.h = 40; e.speed = 72; e.spiky = false; }
  if (kind === 'gobbler') { e.w = 50; e.h = 54; e.speed = 52; e.spiky = true; }
  if (kind === 'whirlie') {
    e.w = 34; e.h = 34; e.flying = true; e.spiky = false;
    e.baseX = x; e.baseY = y; e.axis = opts.axis || 'x'; e.range = opts.still ? 0 : 110;
  }
  // skeletons: tougher walkers that take more than one hit
  if (kind === 'skeleton') { e.w = 36; e.h = 62; e.speed = 66; e.spiky = false; e.hp = 2; e.walkFrames = 8; e.hitFrame = 8; e.stride = 7; e.bones = true; }
  if (kind === 'skeletonW') { e.w = 42; e.h = 70; e.speed = 54; e.spiky = false; e.hp = 3; e.walkFrames = 8; e.hitFrame = 8; e.stride = 7; e.bones = true; }
  // the Bone Captain: a giant skeleton that hunts the player, shrugs off hits and leaps
  if (kind === 'boss') {
    e.w = 74; e.h = 132; e.speed = 82; e.spiky = false; e.hp = 26; e.maxHp = 26; e.throwT = 4; e.walkFrames = 8; e.hitFrame = 8; e.stride = 13; e.bones = true;
    e.boss = true; e.name = 'THE BONE CAPTAIN'; e.leapT = 3.2; e.windT = 0; e.homeX = x;
    if (opts.key !== 'boss3d') sp.setScale(sp.baseScale * 1.85);
  }
  // the Bone Mage stands its ground and throws slow bolts of bone-fire at the player
  if (kind === 'mage') {
    e.w = 36; e.h = 66; e.speed = 0; e.spiky = false; e.hp = 2; e.bones = true; e.mage = true; e.hitFrame = 8;
    e.castCool = 1.1 + Math.random() * 0.6; e.castT = 0; e.frame = 0; e.faceDir = -1;
    if (opts.key !== 'skeletonM3d') e.plain = true;
  }
  if (opts.key && !/3d$/.test(opts.key)) { e.walkFrames = 4; e.hitFrame = 0; }       // drawn fallback sheet
  if (kind === 'urchin') { e.w = 36; e.h = 36; e.flying = true; e.spiky = true; e.baseX = x; e.baseY = y; e.axis = opts.axis || 'x'; e.range = opts.range || 0; e.frames = 3; e.fps = 3; e.sway = 0.25; e.rate = 0.8; }
  if (kind === 'jelly') { e.w = 34; e.h = 38; e.flying = true; e.spiky = false; e.baseX = x; e.baseY = y; e.axis = opts.axis || 'y'; e.range = opts.axis === 'x' ? 120 : 96; e.frames = 3; e.fps = 4; e.rate = 0.7; e.sway = 0.6; }
  if (opts.still) e.speed = 0;
  e.vx = -e.speed || 0;
  return e;
}

// after a white hit-flash, go back to the level's mood tint (if any)
export function restTint(e) { if (!e.sprite || !e.sprite.active) return; if (e.baseTint !== undefined) e.sprite.setTint(e.baseTint); else e.sprite.clearTint(); }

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
  if (e.hitT > 0) {                       // staggered by a hit: knocked back, no walking
    e.hitT -= dt; e.vy += 2400 * dt;
    const bd = { x: e.x, y: e.y, w: e.w - 6, h: e.h };
    level.moveX(bd, (e.kbx || 0) * (e.boss ? 0.25 : 1) * dt); e.kbx = (e.kbx || 0) * Math.max(0, 1 - 7 * dt);
    const hy2 = level.moveY(bd, e.vy * dt); if (hy2 && e.vy > 0) e.vy = 0;
    e.x = bd.x; e.y = bd.y;
    sp.setFrame(e.hitFrame || 0); sp.x = e.x; sp.y = e.y;
    if (e.mage) { e.castT = 0; e.castCool = Math.max(e.castCool, 0.9); }
    if (e.hitT <= 0) restTint(e);
    return;
  }
  if (e.boss) bossBrain(e, dt);
  else if (e.mage) mageBrain(e, dt);
  else if (e.bones) {
    // skeletons notice the player and come for them (but never walk off a ledge)
    const d = e.targetX === undefined ? 999 : e.targetX - e.x;
    if (e.blockT > 0) e.blockT -= dt;
    if (Math.abs(d) < 310 && Math.abs(d) > 24) { const dir = Math.sign(d); e.vx = e.blockT > 0 ? 0 : level.groundAt(e.x + dir * (e.w / 2 + 6), e.y) ? dir * e.speed * 1.45 : 0; e.faceDir = dir; e.aggro = true; }
    else if (e.aggro) { e.aggro = false; if (e.vx === 0) e.vx = -(e.faceDir || 1) * e.speed; else e.vx = Math.sign(e.vx) * e.speed; }
  }
  e.vy += 2400 * dt;
  if (e.vy > 900) e.vy = 900;
  const body = { x: e.x, y: e.y, w: e.w - 6, h: e.h };
  const hx = level.moveX(body, e.vx * dt);
  if (hx) { if (e.aggro) { e.vx = 0; e.blockT = 0.5; } else e.vx = -e.vx; }
  const hy = level.moveY(body, e.vy * dt);
  if (hy && e.vy > 0) { e.vy = 0; if (e.leaping) { e.leaping = false; e.slam = true; } e.onGround = true; }
  e.x = body.x; e.y = body.y;
  // turn at ledges
  if (e.onGround) {
    const ahead = e.x + Math.sign(e.vx) * (e.w / 2 + 4);
    if (!level.groundAt(ahead, e.y)) e.vx = -e.vx;
  }
  e.dist += Math.abs(e.vx) * dt;
  if (e.mage) sp.setFrame(e.plain ? Math.floor(e.t * 3) % 4 : e.frame);
  else sp.setFrame(e.windT > 0 ? (e.hitFrame || 0) : Math.floor(e.dist / (e.stride || 9)) % (e.walkFrames || 4));
  if (e.vx !== 0) sp.setFlipX(e.vx < 0); else if (e.faceDir) sp.setFlipX(e.faceDir < 0);
  sp.x = e.x; sp.y = e.y;
}

// The Bone Mage: faces the player and, when it can see them, raises its arms for a moment and lets
// a bolt go (the scene makes the bolt when e.fire is set). e.sees / e.targetX come from the scene.
function mageBrain(e, dt) {
  e.vx = 0;
  if (e.targetX !== undefined) e.faceDir = e.targetX < e.x ? -1 : 1;
  if (e.castT > 0) {
    const before = e.castT;
    e.castT -= dt;
    e.frame = 4 + Math.min(3, Math.floor((1 - e.castT / 0.62) * 4));
    if (before > 0.22 && e.castT <= 0.22) e.fire = true;          // the bolt leaves near the end of the gesture
    if (e.castT <= 0) e.castCool = 1.75 + Math.random() * 0.3;    // with the gesture, a bolt about every 2.5 s
    return;
  }
  e.frame = Math.floor(e.t * 4) % 4;
  if (e.sees) { e.castCool -= dt; if (e.castCool <= 0) { e.castT = 0.62; e.casting = true; } }
  else e.castCool = Math.max(e.castCool, 0.7);
}

// The boss walks at the player, speeds up when hurt, and every few seconds crouches and leaps:
// the landing sends out a shockwave (handled by the scene through e.slam).
function bossBrain(e, dt) {
  const tx = e.targetX, sp = e.sprite;
  if (tx === undefined || !e.awake) { e.vx = 0; return; }
  const d = tx - e.x, dir = Math.sign(d) || 1, fast = e.hp <= e.maxHp / 2 ? 1.45 : 1;
  e.faceDir = dir;
  if (e.leaping) return;                                   // in the air: keep the leap's speed
  if (e.windT > 0) {                                       // crouch before the leap
    e.windT -= dt; e.vx = 0;
    const k = 1 - e.windT / 0.55;
    sp.setScale(sp.baseScale0 * (1 + 0.1 * k), sp.baseScale0 * (1 - 0.14 * k)); sp.setTint(0xffb090);
    if (e.windT <= 0) { sp.setScale(sp.baseScale0); restTint(e); e.leaping = true; e.onGround = false; e.vy = -860; e.vx = dir * Math.min(430, Math.max(140, Math.abs(d) * 1.05)); e.leapT = (fast > 1 ? 2.4 : 3.4) + Math.random(); }
    return;
  }
  e.leapT -= dt;
  if (e.leapT <= 0 && e.onGround && Math.abs(d) < 640) { e.windT = 0.55; if (sp.baseScale0 === undefined) sp.baseScale0 = sp.scaleX; return; }
  // second attack: when the player keeps away, a ball of bone-fire comes their way (faster once he is hurt)
  e.throwT -= dt;
  if (e.throwT <= 0 && e.onGround && Math.abs(d) > 170 && Math.abs(d) < 640) { e.fire = true; e.throwT = fast > 1 ? 2.1 : 3.3; }
  e.vx = Math.abs(d) > 22 ? dir * e.speed * fast : 0;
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
