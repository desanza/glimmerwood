// The first, code-built Moya rig (kept as the fallback when the animated model cannot load):
// a 3D model made of primitives, posed every frame and rendered into the hero canvas.
// Local space: feet at the origin, facing +X, up +Y, the camera looks along -Z.
import { THREE, getRenderer, addLights, renderScene, mat, fuzzy, ball, capsule, at, shadows } from './r3.js';

const W = 200, H = 180, AX = 100, AY = 132; // same canvas + feet anchor as the 2D hero
const SKIN = 0xb5602c, SKIN_LIGHT = 0xe0975a, LEG = 0x5a3319, LEAF = 0x46a332, LEAF_DARK = 0x1f6427, GOLD = 0xeec040,
  RUST = 0xd9631f, TUNIC = 0x7d4722, WOOD = 0x7a4a22, WOOD_LIGHT = 0xc08e52, BRASS = 0xd69a34, CRYSTAL = 0x2ff0dc;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

let scene = null, camera = null, R = null, failed = false;
let yaw = -0.45, lastT = -1, lights = null;
const tmpV = new THREE.Vector3();

// ---------------------------------------------------------------- pieces
function leafGeo(len, wid, curl = 0.018) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.32, wid * 0.66, len, 0);
  s.quadraticCurveTo(len * 0.32, -wid * 0.66, 0, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const base = new THREE.Color(LEAF_DARK), mid = new THREE.Color(LEAF), tip = new THREE.Color(GOLD), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), t = x / len;
    p.setZ(i, -curl * x * x + Math.abs(y) * 0.25);          // curl back + a soft fold along the midrib
    if (t < 0.5) c.copy(base).lerp(mid, t * 2); else c.copy(mid).lerp(tip, (t - 0.5) * 2);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const leafMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 });

function limb(upLen, loLen, r1, r2, material) {
  const root = new THREE.Group();
  const up = capsule(r1, upLen, material); up.position.y = -upLen / 2; root.add(up);
  const mid = new THREE.Group(); mid.position.y = -upLen; root.add(mid);
  const lo = capsule(r2, loLen, material); lo.position.y = -loLen / 2; mid.add(lo);
  const end = new THREE.Group(); end.position.y = -loLen; mid.add(end);
  return { root, mid, end };
}

function boot() {
  const g = new THREE.Group();
  const wood = mat(WOOD, { roughness: 0.5 }), light = mat(WOOD_LIGHT, { roughness: 0.55 });
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.0, 5.6, 18), wood); cuff.position.y = -1.4; g.add(cuff);
  g.add(at(ball(1, wood, 7.4, 5.0, 5.5), 3.0, -5.0, 0));
  g.add(at(ball(1, light, 7.8, 1.7, 5.9), 3.0, -8.4, 0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.95, 8, 22), light); ring.rotation.x = Math.PI / 2; ring.position.y = 1.1; g.add(ring);
  g.add(at(ball(1, light, 1.3, 1.3, 0.8), 6.2, -3.6, 0));     // little carved knot on the toe
  return g;
}

function capeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#1f6a26'); gr.addColorStop(0.55, '#3f9f30'); gr.addColorStop(1, '#86c93c');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  // darker patches for a painted-leaf feel
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(20,80,30,${0.05 + Math.random() * 0.08})`; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 128, 14 + Math.random() * 26, 5 + Math.random() * 9, Math.random() * 3, 0, 7); g.fill(); }
  // golden veins
  g.strokeStyle = '#f2d45a'; g.lineCap = 'round';
  g.lineWidth = 5; g.beginPath(); g.moveTo(0, 64); g.lineTo(250, 64); g.stroke();
  g.lineWidth = 3;
  for (let x = 22; x < 240; x += 34) { g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 20, 40, x + 46, 10); g.stroke(); g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 20, 88, x + 46, 118); g.stroke(); }
  // bright rim
  g.lineWidth = 7; g.strokeStyle = 'rgba(242,212,90,0.9)'; g.strokeRect(2, 3, 252, 122);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------- build
function build() {
  const skin = fuzzy(SKIN), skinL = fuzzy(SKIN_LIGHT), legM = fuzzy(LEG), tunic = fuzzy(TUNIC), leafF = fuzzy(LEAF), leafD = fuzzy(LEAF_DARK);
  const tilt = new THREE.Group();      // lean / glide pitch (world axes)
  const yawG = new THREE.Group();      // 3/4 view + turning
  const body = new THREE.Group();      // squash & stretch about the feet
  tilt.add(yawG); yawG.add(body);

  // legs + wooden boots
  const legs = [1, -1].map((side) => {
    const l = limb(6.8, 6.6, 3.3, 3.0, legM);
    l.root.position.set(0, 23.4, side * 4.5);
    l.end.add(boot());
    body.add(l.root);
    return l;
  });

  // hips, leaf skirt, torso
  const torso = new THREE.Group(); torso.position.y = 23.4; body.add(torso);
  torso.add(at(ball(8.3, tunic, 1, 0.8, 0.95), 0, 1.5, 0));
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 11.2, 8.5, 22, 1, true), new THREE.MeshPhysicalMaterial({ color: LEAF_DARK, side: THREE.DoubleSide, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0x9fe070) }));
  skirt.position.y = 0.2; torso.add(skirt);
  for (let i = 0; i < 9; i++) {      // leaf tips around the skirt hem
    const a = (i / 9) * Math.PI * 2, lf = new THREE.Mesh(leafGeo(7, 6, 0), leafMat());
    lf.rotation.order = 'YXZ'; lf.rotation.set(0, Math.PI / 2 - a, -Math.PI / 2 - 0.35);
    lf.position.set(Math.cos(a) * 10.2, -2.6, Math.sin(a) * 10.2); torso.add(lf);
  }
  const chest = new THREE.Group(); chest.position.y = 10.2; torso.add(chest);
  chest.add(ball(1, tunic, 8.4, 9.4, 7.9));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(8.5, 1.25, 8, 26), mat(0x4a2c18, { roughness: 0.5 })); belt.rotation.x = Math.PI / 2; belt.position.y = -5.6; chest.add(belt);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(8.9, 1.0, 8, 28), mat(0x4a2c18, { roughness: 0.5 })); strap.rotation.set(Math.PI / 2, 0.75, 0); strap.position.y = 0.5; chest.add(strap);

  // glowing chest crystal in a brass ring
  const crystal = new THREE.Group(); crystal.position.set(8.0, 1.4, 0); chest.add(crystal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7, 1.0, 8, 22), mat(BRASS, { metalness: 0.9, roughness: 0.28 })); ring.rotation.y = Math.PI / 2; crystal.add(ring);
  const gemMat = new THREE.MeshStandardMaterial({ color: CRYSTAL, emissive: CRYSTAL, emissiveIntensity: 2.4, roughness: 0.15, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(3.1, 0), gemMat); gem.scale.set(0.75, 1, 1); gem.position.x = 0.6; crystal.add(gem);
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: CRYSTAL, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0.85 }));
  glow.scale.set(13, 13, 1); glow.position.x = 2.5; crystal.add(glow);

  // leafy scarf round the neck
  const neck = new THREE.Group(); neck.position.y = 19.4; torso.add(neck);
  const capeAnchor = new THREE.Object3D(); capeAnchor.position.set(-6.5, 0.5, 0); neck.add(capeAnchor);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(6.9, 3.1, 12, 26), leafF); scarf.rotation.set(Math.PI / 2, 0.12, 0); neck.add(scarf);
  for (const a of [-1.5, -0.8, -0.1, 0.6, 1.3]) {
    const lf = new THREE.Mesh(leafGeo(9.5, 6.5, 0.01), leafMat());
    lf.rotation.order = 'YXZ'; lf.rotation.set(0, Math.PI / 2 - a, -Math.PI / 2 - 0.3);
    lf.position.set(Math.cos(a) * 8.2, -1.2, Math.sin(a) * 8.2); neck.add(lf);
  }

  // arms
  const arms = [1, -1].map((side) => {
    const l = limb(6.2, 5.8, 2.7, 2.5, skin);
    l.root.position.set(0.5, 16.2, side * 8.4);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 3.6, 16), leafD); wrap.position.y = -4.4; l.mid.add(wrap);
    const hand = new THREE.Group(); hand.position.y = -1.6; l.end.add(hand);
    hand.add(ball(3.7, skin, 1, 1.05, 0.95));
    hand.add(at(ball(1.6, skin), 2.0, 0.4, side * 1.2));
    l.hand = hand;
    torso.add(l.root);
    return l;
  });

  // head
  const head = new THREE.Group(); head.position.set(1.2, 31.0, 0); torso.add(head);
  head.add(ball(1, skin, 12.9, 12.2, 12.4));
  head.add(at(ball(1, skinL, 9.6, 9.0, 10.2), 4.6, -1.8, 0));          // lighter face
  head.add(at(ball(1.35, fuzzy(0x9a4f24)), 13.9, -2.6, 0));            // nose
  // moss cap
  head.add(at(ball(1, new THREE.MeshPhysicalMaterial({ color: 0x4a9a34, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xc8f08a), sheenRoughness: 0.4 }), 11.6, 5.6, 11.2), -1.2, 8.6, 0));
  // leaf ears (big, sweeping back) + a crest of leaves: the silhouette
  const ears = [1, -1].map((side) => {
    const pivot = new THREE.Group(); pivot.position.set(-2.5, 5.5, side * 10.8);
    const lf = new THREE.Mesh(leafGeo(25, 12.5), leafMat());
    lf.rotation.set(0, side * -0.5, 0); pivot.add(lf);
    pivot.rotation.z = 2.5; head.add(pivot);
    return pivot;
  });
  const crest = [];
  [[1.55, 12, RUST], [1.95, 16, GOLD], [2.35, 19, LEAF], [2.72, 16, GOLD], [3.05, 12, RUST]].forEach(([ang, len], i) => {
    const pivot = new THREE.Group(); pivot.position.set(-1 - i * 1.3, 10.5 - i * 0.9, 0);
    const lf = new THREE.Mesh(leafGeo(len, 8.5, 0.012), leafMat());
    lf.rotation.x = (i % 2 ? 1 : -1) * 0.35; pivot.add(lf);
    pivot.rotation.z = ang; pivot.userData.base = ang; head.add(pivot); crest.push(pivot);
  });

  // big expressive eyes
  const white = mat(0xffffff, { roughness: 0.12 }), irisM = new THREE.MeshStandardMaterial({ color: 0xf2a428, emissive: 0x7a3a00, emissiveIntensity: 0.6, roughness: 0.2 }),
    pupilM = mat(0x1a0f0a, { roughness: 0.1 }), glintM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyes = [1, -1].map((side) => {
    const g = new THREE.Group(); g.position.set(8.6, 1.6, side * 5.7); g.rotation.y = side * -0.42;
    g.add(ball(5.7, white));
    const look = new THREE.Group(); g.add(look);
    look.add(at(ball(1, irisM, 1.5, 3.9, 3.9), 4.5, 0, 0));
    look.add(at(ball(1, pupilM, 1.2, 2.2, 2.2), 5.15, 0, 0));
    look.add(at(ball(1.0, glintM), 5.5, 1.5, side * 1.3));
    const lid = new THREE.Mesh(new THREE.SphereGeometry(6.05, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), skin);
    g.add(lid);
    // a dark lash line along the lid edge gives her a keen, focused look
    const lash = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.55, 6, 18, Math.PI * 2), mat(0x3a1f12, { roughness: 0.6 }));
    lash.rotation.x = Math.PI / 2; lash.position.y = 4.75; lid.add(lash);
    head.add(g);
    return { g, look, lid };
  });
  // guardian markings: two pale stripes on each cheek
  for (const side of [1, -1]) for (const k of [0, 1]) {
    const st = ball(1, mat(0xf6d9a6, { roughness: 0.7 }), 0.6, 3.0 - k * 0.6, 1.0);
    st.position.set(8.9 - k * 1.2, -5.2 + k * 0.4, side * (8.6 + k * 1.3)); st.rotation.set(side * 0.5, 0, 0.5); head.add(st);
  }
  // mouth: a smile curve and an open mouth
  const smile = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.6, 6, 14, Math.PI), mat(0x5a2414, { roughness: 0.6 }));
  smile.rotation.set(0, Math.PI / 2, Math.PI); smile.position.set(12.4, -6.0, 0); head.add(smile);
  const mouth = at(ball(1, mat(0x7a1f1f, { roughness: 0.5 }), 1.5, 2.6, 3.1), 12.6, -7.0, 0); head.add(mouth);

  // leaf cape: a ribbon that follows the simulated chain (world space, not turned with the body)
  const N = 9, capeGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3 * 3), uv = new Float32Array(N * 3 * 2), idx = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { uv[(i * 3 + k) * 2] = i / (N - 1); uv[(i * 3 + k) * 2 + 1] = k / 2; }
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  capeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  capeGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  capeGeo.setIndex(idx);
  const cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({ map: capeTexture(), side: THREE.DoubleSide, roughness: 0.62 }));
  cape.frustumCulled = false;

  const root = new THREE.Group(); root.add(tilt); root.add(cape);
  shadows(root);
  return { root, tilt, yawG, body, torso, chest, head, legs, arms, ears, crest, eyes, smile, mouth, cape, capeAnchor, glow, gem, N };
}

function init() {
  if (scene || failed) return;
  if (!getRenderer()) { failed = true; return; }
  try {
    scene = new THREE.Scene();
    lights = addLights(scene);
    // ART > 1 draws Moya larger than her collision box so she reads well on screen
    const p = 0.13, d = 220, cy = 40, ART = 1.22;
    const top = AY / ART - cy * Math.cos(p);
    camera = new THREE.OrthographicCamera(-AX / ART, (W - AX) / ART, top, top - H / ART, 1, 600);
    camera.position.set(0, cy + d * Math.sin(p), d * Math.cos(p));
    camera.lookAt(0, cy, 0);
    R = build();
    scene.add(R.root);
    moyaRig.ok = true;
  } catch (e) {
    failed = true; scene = null; moyaRig.ok = false;
    console.warn('3D hero unavailable, using the drawn one', e);
  }
}

// ---------------------------------------------------------------- posing
function setArm(a, side, sh, el, abd = 0.2) { a.root.rotation.set(-side * abd, 0, sh); a.mid.rotation.z = el; }
function setLeg(l, side, hip, knee, foot = 0, abd = 0) { l.root.rotation.set(-side * abd, 0, hip); l.mid.rotation.z = -knee; l.end.rotation.z = knee - hip + foot; }

function applyPose(p) {
  const f = p.facing >= 0 ? 1 : -1, st = p.state || 'idle', t = p.time || 0, gl = clamp(p.glide || 0, 0, 1);
  // turn smoothly through a 3/4 view; the menu pose looks into the scene
  let dt = t - lastT; lastT = t;
  if (!(dt > 0 && dt < 0.2)) dt = 1;
  let target = f > 0 ? -0.45 : -(Math.PI - 0.45);
  if (p.menu) target = 0.62;
  if (p.yaw !== undefined) target = p.yaw;
  yaw = dt >= 1 ? target : lerp(yaw, target, 1 - Math.exp(-16 * dt));
  R.yawG.rotation.y = yaw;

  const sq = p.squash || 1, sxz = 1 / Math.sqrt(Math.max(0.3, sq));
  R.body.scale.set(sxz, sq, sxz);
  R.body.position.y = -(p.bob || 0);

  // base pose
  let lean = (p.lean || 0), pitch = 0, roll = 0;
  let aR = [0.12, 0.3, 0.24], aL = [-0.05, 0.3, 0.24];      // shoulder swing, elbow, spread
  let lR = [0.1, 0.1, 0, 0.05], lL = [-0.1, 0.1, 0, 0.05];  // hip, knee, foot, spread
  let headZ = -(p.lookY || 0) * 0.28, headY = 0, earLag = 0, lidA = -0.3, mouthOpen = 0;
  const sw = Math.sin(t * 2.6);

  if (st === 'idle') {
    aR = [0.14 + sw * 0.03, 0.32, 0.26]; aL = [-0.06 - sw * 0.03, 0.34, 0.26];
    lR = [0.12, 0.12, 0, 0.06]; lL = [-0.1, 0.1, 0, 0.06];
    const look = Math.sin(t * 0.55); headY = Math.abs(look) > 0.75 ? Math.sign(look) * (Math.abs(look) - 0.75) * 2.2 : 0;
    earLag = Math.sin(t * 1.7) * 0.06;
  } else if (st === 'run') {
    const ph = p.runPhase || 0, k = clamp(p.speedK || 1, 0.5, 1.3), s = Math.sin(ph), c = Math.cos(ph);
    lR = [0.95 * s * k, 0.2 + 1.15 * Math.max(0, c), 0, 0.02]; lL = [-0.95 * s * k, 0.2 + 1.15 * Math.max(0, -c), 0, 0.02];
    aR = [-0.95 * s * k, 1.25, 0.2]; aL = [0.95 * s * k, 1.25, 0.2];
    lean += 0.16 + (p.sprint ? 0.12 : 0);
    earLag = -0.28 + Math.sin(ph * 2) * 0.08;
  } else if (st === 'skid') {
    lR = [0.8, 0.25, 0.2, 0.05]; lL = [0.45, 0.6, 0.2, 0.05]; aR = [0.9, 0.3, 0.8]; aL = [0.5, 0.3, 0.8]; earLag = 0.3;
  } else if (st === 'jump') {
    lR = [1.05, 1.55, 0.3, 0.04]; lL = [-0.35, 0.6, 0.4, 0.04]; aR = [2.75, 0.2, 0.3]; aL = [-0.75, 0.55, 0.35]; earLag = -0.35; mouthOpen = 0.6;
  } else if (st === 'fall' || st === 'glide') {
    const fl = Math.sin(t * 17) * 0.1;
    lR = [0.45, 0.7, 0.5, 0.1]; lL = [-0.25, 0.4, 0.5, 0.1]; aR = [2.3 + fl, 0.25, 0.9]; aL = [2.6 - fl, 0.25, 0.9]; earLag = 0.45;
  } else if (st === 'swim') {
    // breaststroke: arms sweep, legs kick; nose follows the way she is heading
    const k = Math.sin(t * 5.2), kick = Math.sin(t * 9), tilt = p.swimTilt || 0;
    pitch = 1.05 + tilt * 0.55;
    aR = [1.9 + k * 0.7, 0.25, 0.75 - k * 0.45]; aL = [1.9 + k * 0.7, 0.25, 0.75 - k * 0.45];
    lR = [-0.25 + kick * 0.35, 0.25 + Math.max(0, kick) * 0.4, 0.7, 0.18]; lL = [-0.25 - kick * 0.35, 0.25 + Math.max(0, -kick) * 0.4, 0.7, 0.18];
    headZ += 0.8; earLag = 0.5 + k * 0.08;
  } else if (st === 'wall') {
    lR = [0.35, 0.95, 0.2, 0.05]; lL = [-0.55, 1.15, 0.2, 0.05]; aR = [-0.4, 0.8, 0.3]; aL = [-2.3, 0.4, 0.2]; lean -= 0.16; headZ -= 0.25; earLag = 0.3;
  } else if (st === 'pound') {
    lR = [1.5, 2.1, 0, 0.1]; lL = [1.3, 2.1, 0, 0.1]; aR = [0.1, 0.05, 0.1]; aL = [-0.9, 1.2, 0.4]; pitch = 0.35; earLag = 0.6; lidA = 0.25;
  } else if (st === 'hurt') {
    lR = [0.6, 0.5, 0, 0.2]; lL = [-0.45, 0.6, 0, 0.2]; aR = [-2.3, 0.3, 0.8]; aL = [-2.0, 0.3, 0.8]; lean -= 0.32; headZ += 0.3; earLag = 0.5; mouthOpen = 1;
  } else if (st === 'win') {
    const w = Math.sin(t * 9) * 0.15;
    lR = [0.15, 0.2, 0, 0.1]; lL = [-0.15, 0.2, 0, 0.1]; aR = [2.9 + w, 0.15, 0.5]; aL = [2.7 - w, 0.15, 0.5]; mouthOpen = 1; earLag = Math.sin(t * 9) * 0.15;
  }

  // glide: belly down, arms and legs spread, leaf cape wide
  if (gl > 0.01) {
    pitch = lerp(pitch, 1.0, gl); roll = -0.55 * gl;
    aR = [lerp(aR[0], 1.9, gl), lerp(aR[1], 0.1, gl), lerp(aR[2], 1.3, gl)]; aL = [lerp(aL[0], 1.9, gl), lerp(aL[1], 0.1, gl), lerp(aL[2], 1.3, gl)];
    lR = [lerp(lR[0], -0.3, gl), lerp(lR[1], 0.2, gl), 0.6 * gl, lerp(lR[3], 0.5, gl)]; lL = [lerp(lL[0], -0.3, gl), lerp(lL[1], 0.2, gl), 0.6 * gl, lerp(lL[3], 0.5, gl)];
    headZ += 0.75 * gl;
  }

  // punch: wind up, thrust, big fist
  let handScale = 1, twist = 0;
  if (p.punch >= 0) {
    const q = p.punch, wind = sstep(0, 0.1, q) * (1 - sstep(0.1, 0.25, q)), thrust = sstep(0.08, 0.26, q) * (1 - sstep(0.62, 1, q));
    const tgt = p.punchUp ? 3.05 : 1.55;
    aR = [lerp(aR[0], tgt, thrust) - 0.7 * wind, lerp(aR[1], 0.02, thrust) + 0.8 * wind, lerp(aR[2], 0.08, thrust)];
    aL = [lerp(aL[0], -0.8, thrust), lerp(aL[1], 1.1, thrust), aL[2]];
    handScale = 1 + 0.95 * thrust; twist = -0.3 * thrust + 0.2 * wind; lean += 0.12 * thrust; lidA = 0.2;
  }

  if (st === 'swim') roll = -0.35;
  R.tilt.rotation.set(roll, 0, -f * (lean + pitch));
  R.yawG.rotation.y = yaw + f * twist;
  setArm(R.arms[0], 1, aR[0], aR[1], aR[2]); setArm(R.arms[1], -1, aL[0], aL[1], aL[2]);
  setLeg(R.legs[0], 1, lR[0], lR[1], lR[2], lR[3]); setLeg(R.legs[1], -1, lL[0], lL[1], lL[2], lL[3]);
  R.arms[0].hand.scale.setScalar(handScale);
  R.chest.scale.y = 1 + (st === 'idle' ? sw * 0.018 : 0);
  R.head.rotation.set(0, headY, headZ);
  R.ears.forEach((e, i) => { e.rotation.z = 2.5 + earLag + Math.sin(t * 3.1 + i) * 0.04; });
  R.crest.forEach((c, i) => { c.rotation.z = c.userData.base + earLag * 0.5 + Math.sin(t * 2.3 + i * 0.8) * 0.035; });

  // face
  const ex = p.expr || 'smile';
  if (ex === 'open') { lidA = -0.5; mouthOpen = Math.max(mouthOpen, 0.7); }
  if (ex === 'focus') lidA = Math.max(lidA, 0.22);
  const shut = p.blink || ex === 'happy' || ex === 'hurt';
  if (ex === 'happy' || ex === 'hurt') mouthOpen = 1;
  for (const e of R.eyes) { e.lid.rotation.z = -(shut ? 1.42 : lidA); e.look.rotation.z = clamp(-(p.lookY || 0) * 0.25, -0.3, 0.3); }
  R.mouth.visible = mouthOpen > 0.3; R.smile.visible = !R.mouth.visible;
  R.mouth.scale.set(1.5, 2.6 * (0.6 + 0.4 * mouthOpen), 3.1);

  // crystal pulse
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
  R.glow.material.opacity = 0.35 + 0.25 * pulse; R.glow.scale.setScalar(11 + 4 * pulse);
  R.gem.material.emissiveIntensity = 1.2 + 0.8 * pulse; R.gem.rotation.x = t * 1.4;

  // leaf cape along the chain
  const tail = p.tail, N = R.N, pos = R.cape.geometry.attributes.position;
  if (tail && tail.length >= N) {
    R.cape.visible = true;
    R.root.updateMatrixWorld(true);
    R.capeAnchor.getWorldPosition(tmpV);
    const offX = tmpV.x - tail[0].x, offY = tmpV.y + tail[0].y;   // pin the chain to the back of the neck
    const wide = 1 + 1.25 * gl;
    for (let i = 0; i < N; i++) {
      const a = tail[Math.max(0, i - 1)], b = tail[Math.min(N - 1, i + 1)];
      let tx = b.x - a.x, ty = -(b.y - a.y); const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      const u = i / (N - 1), w = (3.2 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 11.5) * wide * (u > 0.94 ? 0.35 : 1);
      const nx = -ty, ny = tx, px = tail[i].x + offX, py = -tail[i].y + offY, flap = Math.sin(t * 6 - u * 5) * 1.2 * u;
      const inPlane = 0.6 + 0.25 * gl, depth = 0.8 - 0.3 * gl;
      for (let k = 0; k < 3; k++) {
        const s = k - 1, j = (i * 3 + k) * 3;
        pos.array[j] = px + nx * w * 0.5 * s * inPlane - (k === 1 ? nx * w * 0.1 : 0);
        pos.array[j + 1] = py + ny * w * 0.5 * s * inPlane - (k === 1 ? ny * w * 0.1 : 0) + flap * s;
        pos.array[j + 2] = -2 + s * w * 0.5 * depth;
      }
    }
    pos.needsUpdate = true;
    R.cape.geometry.computeVertexNormals();
  } else R.cape.visible = false;
}

export const moyaRig = {
  ok: false,
  W, H, AX, AY,
  init,
  // build Moya and start compiling her shaders in the background; resolves when ready to draw
  prewarm() {
    if (!scene) init();
    const r = getRenderer();
    if (!scene || !r || !r.compileAsync) return Promise.resolve();
    return r.compileAsync(scene, camera).catch(() => {});
  },
  // Render Moya in the given pose. Returns a canvas of (W x H) * pxScale pixels, or null.
  render(pose, pxScale = 1.5) {
    if (!scene) init();
    if (!scene) return null;
    applyPose(pose);
    return renderScene(scene, camera, W * pxScale, H * pxScale);
  },
  // tint the lights per level (hex colours), e.g. night or sunset
  setMood(keyColor = 0xfff0d8, rimColor = 0xbfe2ff, k = 1) {
    if (!scene) init();
    if (!lights) return;
    lights.key.color.setHex(keyColor); lights.rim.color.setHex(rimColor);
    lights.key.intensity = 1.75 * k; lights.rim.intensity = 1.9 * k;
  },
};
