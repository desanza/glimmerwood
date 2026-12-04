// Moya as an animated 3D character: a rigged model (KayKit "Rogue Hooded", CC0, by Kay Lousberg)
// with real run, jump, punch, blade and crossbow animations. It is posed for the current frame
// and rendered into the hero canvas. Until it has loaded (or if it cannot), the older code-built
// Moya rig is used instead.
// Game space: feet at the origin, facing +X, up +Y, the camera looks along -Z.
import { THREE, getRenderer, addLights, renderScene } from './r3.js';
import { GLTFLoader } from '../../lib/three-addons/GLTFLoader.js';
import { moyaRig } from './moyarig.js';

const W = 200, H = 180, AX = 100, AY = 132;
const URL_MODEL = new URL('../../assets/models/Rogue_Hooded.glb', import.meta.url).href;
const PX = 40;                         // pixels per model unit (the model is about 2.25 units tall with the hood)
const SIDE = Math.PI / 2 - 0.45;       // turned a little towards the viewer
const UPPER = /^(spine|chest|head|upperarm|lowerarm|wrist|hand|elbowIK|handIK)/;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

let scene = null, camera = null, lights = null, model = null, mixer = null, holder = null, tilt = null, glider = null;
let ready = false, failed = false, loading = null;
const acts = {};                       // name -> { up, lo, dur }
const cur = { up: null, lo: null, upT0: 0, loT0: 0 };
let yaw = SIDE, lastT = -1, weaponMeshes = {};

// one-shot attack clips: [clip, start, end] seconds of the part that reads as the strike
const ATTACK = {
  none: ['Unarmed_Melee_Attack_Punch_A', 0.02, 0.62],
  blade: ['1H_Melee_Attack_Slice_Diagonal', 0.1, 0.72],
  bow: ['1H_Ranged_Shoot', 0.0, 0.5],
  up: ['1H_Melee_Attack_Chop', 0.1, 0.7],
};
const USED = ['Idle', 'Unarmed_Idle', 'Running_A', 'Running_B', 'Walking_A', 'Jump_Idle', 'Jump_Start', 'Jump_Land', 'Hit_A', 'Death_A', 'Cheer',
  'Unarmed_Melee_Attack_Punch_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop', '1H_Ranged_Shoot', '1H_Ranged_Aiming', 'Dodge_Forward'];

function splitClip(clip) {
  const up = [], lo = [];
  for (const tr of clip.tracks) (UPPER.test(tr.name) ? up : lo).push(tr);
  return { up: new THREE.AnimationClip(clip.name + '#up', clip.duration, up), lo: new THREE.AnimationClip(clip.name + '#lo', clip.duration, lo) };
}

function leafWing(len, wid) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(len * 0.3, wid * 0.7, len, 0); s.quadraticCurveTo(len * 0.3, -wid * 0.7, 0, 0);
  const g = new THREE.ShapeGeometry(s, 12), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const a = new THREE.Color(0x1f6427), b = new THREE.Color(0x58b83b), c2 = new THREE.Color(0xeec040), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) / len; p.setZ(i, -0.012 * p.getX(i) * p.getX(i) + Math.abs(p.getY(i)) * 0.3); if (t < 0.6) c.copy(a).lerp(b, t / 0.6); else c.copy(b).lerp(c2, (t - 0.6) / 0.4); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }));
}

// The pack's rogue wears green, which disappears against grass and trees. Repaint the green
// parts of her texture (hood, cape, tunic) a deep red so she stands out in every world.
const HOOD_HUE = 354;
function recolour(tex) {
  try {
    const img = tex.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn;
      if (dl < 0.06 || mx !== gg) continue;                                   // only clearly green pixels
      let h = 60 * ((b - r) / dl + 2); if (h < 80 || h > 178) continue;
      const sat = Math.min(1, (dl / mx) * 1.08), v = Math.min(1, mx * 1.12), hh = HOOD_HUE / 60, cc = v * sat, x = cc * (1 - Math.abs((hh % 2) - 1)), m = v - cc;
      const [r2, g2, b2] = hh < 1 ? [cc, x, 0] : hh < 2 ? [x, cc, 0] : hh < 3 ? [0, cc, x] : hh < 4 ? [0, x, cc] : hh < 5 ? [x, 0, cc] : [cc, 0, x];
      a[i] = (r2 + m) * 255; a[i + 1] = (g2 + m) * 255; a[i + 2] = (b2 + m) * 255;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.magFilter = tex.magFilter; t.minFilter = tex.minFilter; t.generateMipmaps = tex.generateMipmaps; t.channel = tex.channel;
    return t;
  } catch (e) { return tex; }
}

function setup(gltf) {
  scene = new THREE.Scene();
  lights = addLights(scene);
  const p = 0.13, d = 220, cy = 40, ART = 1.0;
  const top = AY / ART - cy * Math.cos(p);
  camera = new THREE.OrthographicCamera(-AX / ART, (W - AX) / ART, top, top - H / ART, 1, 600);
  camera.position.set(0, cy + d * Math.sin(p), d * Math.cos(p)); camera.lookAt(0, cy, 0);

  model = gltf.scene;
  model.scale.setScalar(PX);
  if (!/[?&]greenhood/.test(location.search)) {
    const done = new Map();
    model.traverse((o) => { const m = o.material; if (m && m.map) { if (!done.has(m.map)) done.set(m.map, recolour(m.map)); m.map = done.get(m.map); m.needsUpdate = true; } });
  }
  model.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) { o.material.envMapIntensity = 1; } }
    if (o.isMesh && !o.isSkinnedMesh && o.name !== 'Rogue_Cape') { weaponMeshes[o.name] = o; o.visible = false; }
  });
  if (weaponMeshes.Knife) weaponMeshes.Knife.scale.multiplyScalar(1.55);
  tilt = new THREE.Group(); holder = new THREE.Group();
  holder.add(model); tilt.add(holder); scene.add(tilt);
  // a leaf glider that unfurls when gliding
  // (world-aligned: one leaf sweeps back, one forward, like a hang-glider held overhead)
  glider = new THREE.Group();
  const back = leafWing(70, 40); back.rotation.set(0.5, 0, Math.PI - 0.18); back.position.set(-4, 0, 4); glider.add(back);
  const front = leafWing(58, 36); front.rotation.set(0.5, 0, 0.14); front.position.set(4, 0, 4); glider.add(front);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 20, 8), new THREE.MeshStandardMaterial({ color: 0x3a7a2c, roughness: 0.7 })); stem.position.set(0, -10, 2); glider.add(stem);
  glider.position.set(0, 64, 0); glider.visible = false; scene.add(glider);

  if (hero3d._mood) { const [kc, rc, k] = hero3d._mood; lights.key.color.setHex(kc); lights.rim.color.setHex(rc); lights.key.intensity = 1.75 * k; lights.rim.intensity = 1.9 * k; }
  mixer = new THREE.AnimationMixer(model);
  for (const name of USED) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip) continue;
    const sp = splitClip(clip), up = mixer.clipAction(sp.up), lo = mixer.clipAction(sp.lo);
    for (const a of [up, lo]) { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.play(); a.setEffectiveWeight(0); a.setEffectiveTimeScale(0); }
    acts[name] = { up, lo, dur: clip.duration, w: { up: 0, lo: 0 } };
  }
}

function load() {
  if (loading) return loading;
  if (!getRenderer()) { failed = true; return (loading = Promise.resolve(false)); }
  loading = new Promise((resolve) => {
    new GLTFLoader().load(URL_MODEL, (gltf) => {
      try { setup(gltf); ready = true; hero3d.ok = true; resolve(true); } catch (e) { console.warn('animated hero failed', e); failed = true; resolve(false); }
    }, undefined, (e) => { console.warn('animated hero could not load', e); failed = true; resolve(false); });
  });
  return loading;
}

// pick the clip for each half of the body and where in the clip we are
function choose(p, t) {
  const st = p.state || 'idle', w = p.weapon || 'none';
  let lo = 'Idle', loTime = null, up = null, upTime = null;
  if (p.dead) { lo = 'Death_A'; loTime = -1; }
  else if (st === 'hurt') { lo = 'Hit_A'; loTime = -1; }
  else if (st === 'win') lo = 'Cheer';
  else if (st === 'run' || st === 'skid') { lo = p.sprint ? 'Running_B' : 'Running_A'; loTime = ((p.runPhase || 0) / (Math.PI * 2)); }
  else if (st === 'swim') { lo = 'Running_A'; loTime = t * 0.55; }
  else if (st === 'jump' || st === 'fall' || st === 'glide' || st === 'wall' || st === 'pound') lo = 'Jump_Idle';
  else lo = w === 'none' ? 'Unarmed_Idle' : 'Idle';
  if (!acts[lo]) lo = 'Idle';
  if (p.punch >= 0 && !p.dead) {
    const A = ATTACK[p.punchUp ? 'up' : w] || ATTACK.none;
    if (acts[A[0]]) { up = A[0]; upTime = A[1] + (A[2] - A[1]) * clamp(p.punch, 0, 1); if (st === 'idle') { lo = A[0]; loTime = -2; } }
  } else if (w === 'bow' && (st === 'idle' || st === 'run') && acts['1H_Ranged_Aiming']) { up = '1H_Ranged_Aiming'; }
  return { lo, loTime, up: up || lo, upTime, attack: upTime };
}

function applyPose(p) {
  const f = p.facing >= 0 ? 1 : -1, st = p.state || 'idle', t = p.time || 0, gl = clamp(p.glide || 0, 0, 1);
  let dt = t - lastT; lastT = t;
  const snap = !(dt > 0 && dt < 0.2);
  if (snap) dt = 0.016;

  // facing: turn smoothly, showing the face on the way round
  let target = f > 0 ? SIDE : -SIDE;
  if (p.menu) target = SIDE - 0.28 + (p.lookX || 0) * 0.22;     // title screen: a three-quarter view, face to the light
  if (p.portrait) target = SIDE - 0.25;
  if (p.yaw !== undefined) target = p.yaw;
  yaw = snap ? target : lerp(yaw, target, 1 - Math.exp(-15 * dt));
  holder.rotation.y = yaw;

  // weapon in hand
  const w = p.weapon || 'none';
  if (weaponMeshes.Knife) weaponMeshes.Knife.visible = w === 'blade';
  if (weaponMeshes['1H_Crossbow']) weaponMeshes['1H_Crossbow'].visible = w === 'bow';

  // animation: lower and upper body each follow their own clip
  const c = choose(p, t);
  for (const half of ['lo', 'up']) {
    const key = c[half];
    if (cur[half] !== key) { cur[half] = key; cur[half + 'T0'] = t; }
    const k = snap ? 1 : 1 - Math.exp(-dt / 0.055);
    for (const name in acts) {
      const a = acts[name], want = name === key ? 1 : 0;
      a.w[half] = snap ? want : lerp(a.w[half], want, k);
      if (a.w[half] < 0.002) a.w[half] = 0;
      a[half].setEffectiveWeight(a.w[half]);
    }
    const a = acts[key];
    let time;
    const given = half === 'lo' ? c.loTime : c.upTime;
    if (half === 'up' && c.attack !== null && c.attack !== undefined) time = c.attack;
    else if (half === 'lo' && given === -2) time = c.attack;                 // standing attack: legs follow the swing too
    else if (given === -1 || (half === 'up' && c.loTime === -1)) time = Math.min(a.dur - 0.02, t - cur[half + 'T0']);   // one-shot, hold the end
    else if (given !== null && given !== undefined && half === 'lo') time = (((given % 1) + 1) % 1) * a.dur;
    else if (half === 'up' && c.up === c.lo && c.loTime !== null && c.loTime !== undefined && c.loTime >= 0) time = (((c.loTime % 1) + 1) % 1) * a.dur;
    else time = (t % a.dur);
    a[half].time = clamp(time, 0, a.dur - 0.001);
  }
  mixer.update(0);

  // body attitude
  const sq = p.squash || 1, sxz = 1 / Math.sqrt(Math.max(0.3, sq));
  holder.scale.set(sxz, sq, sxz);
  holder.position.y = -(p.bob || 0) * 0.4;
  let pitch = (p.lean || 0) * 0.5, roll = 0;
  if (st === 'jump') pitch -= 0.08;
  if (st === 'fall') pitch += 0.1;
  if (st === 'wall') pitch -= 0.2;
  if (st === 'pound') pitch += 0.45;
  if (st === 'skid') pitch -= 0.1;
  if (st === 'swim') { pitch = 1.15 + (p.swimTilt || 0) * 0.45; roll = -0.3; holder.position.y += 14; }
  if (gl > 0.01) { pitch = lerp(pitch, 0.5, gl); roll = -0.2 * gl; holder.position.y += 4 * gl; }
  tilt.rotation.set(roll, 0, -f * pitch);
  glider.visible = gl > 0.03;
  if (glider.visible) { glider.scale.set(gl * f, gl, gl); glider.position.set(8 * f, 58 + Math.sin(t * 5) * 1.5, 0); glider.rotation.z = -f * 0.12 + Math.sin(t * 3.3) * 0.04; }
}

export const hero3d = {
  ok: false,
  W, H, AX, AY,
  get animated() { return ready; },
  init() { load(); },
  // load the model and compile its shaders; resolves when Moya can be drawn
  prewarm() {
    return load().then((ok) => {
      const r = getRenderer();
      if (!ok || !r || !r.compileAsync) return moyaRig.prewarm ? (ok ? undefined : moyaRig.prewarm()) : undefined;
      return r.compileAsync(scene, camera).catch(() => {});
    });
  },
  render(pose, pxScale = 1.5) {
    if (!ready) { if (!loading) load(); return failed || !getRenderer() ? moyaRig.render(pose, pxScale) : moyaRig.render(pose, pxScale); }
    applyPose(pose);
    return renderScene(scene, camera, W * pxScale, H * pxScale);
  },
  setMood(keyColor = 0xfff0d8, rimColor = 0xbfe2ff, k = 1) {
    moyaRig.setMood(keyColor, rimColor, k);
    hero3d._mood = [keyColor, rimColor, k];
    if (!lights) return;
    lights.key.color.setHex(keyColor); lights.rim.color.setHex(rimColor);
    lights.key.intensity = 1.75 * k; lights.rim.intensity = 1.9 * k;
  },
};
