// Shared Three.js setup: one small offscreen WebGL renderer used to draw 3D characters and
// objects into canvases that Phaser then shows as sprites ("pre-rendered 3D" look).
import * as THREE from '../../lib/three.module.min.js';

export { THREE };

let renderer = null, envTex = null, failed = false;

export function getRenderer() {
  if (renderer || failed) return renderer;
  try {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;      // keep colours rich; lights are tuned to stay below white
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  } catch (e) {
    failed = true; renderer = null;
  }
  return renderer;
}

// A soft sky/ground gradient used for reflections and ambient light.
export function getEnv() {
  if (envTex) return envTex;
  const r = getRenderer();
  if (!r) return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#9fd0ff'); gr.addColorStop(0.42, '#eaf4ff'); gr.addColorStop(0.5, '#fff0cf');
  gr.addColorStop(0.58, '#b9a27a'); gr.addColorStop(1, '#4a3d33');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  // a warm sun blob and a cool back light
  const sun = g.createRadialGradient(60, 34, 0, 60, 34, 46); sun.addColorStop(0, 'rgba(255,246,214,1)'); sun.addColorStop(1, 'rgba(255,246,214,0)');
  g.fillStyle = sun; g.fillRect(0, 0, 256, 128);
  const back = g.createRadialGradient(196, 40, 0, 196, 40, 40); back.addColorStop(0, 'rgba(210,235,255,0.9)'); back.addColorStop(1, 'rgba(210,235,255,0)');
  g.fillStyle = back; g.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(r);
  envTex = pm.fromEquirectangular(tex).texture;
  tex.dispose(); pm.dispose();
  return envTex;
}

// Standard three-point lighting for a subject near the origin, facing +X, camera on +Z.
export function addLights(scene, k = 1, shadowSize = 90) {
  scene.environment = getEnv();
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xfff0d8, 1.75 * k); key.position.set(-70, 150, 160); scene.add(key);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -shadowSize; sc.right = shadowSize; sc.top = shadowSize; sc.bottom = -shadowSize; sc.near = 10; sc.far = 600;
  key.shadow.bias = -0.0015; key.shadow.normalBias = 0.9; key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight(0xbfe2ff, 1.9 * k); rim.position.set(90, 70, -140); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffd9b0, 0.35 * k); fill.position.set(120, -20, 120); scene.add(fill);
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a3a2a, 0.5 * k); scene.add(hemi);
  return { key, rim, fill, hemi };
}

// Render a scene and return the renderer canvas (valid until the next render call).
export function renderScene(scene, camera, w, h) {
  const r = getRenderer();
  if (!r) return null;
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  if (r.domElement.width !== W || r.domElement.height !== H) r.setSize(W, H, false);
  r.clear();
  r.render(scene, camera);
  return r.domElement;
}

// Handy mesh builders.
export function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o });
}
export function fuzzy(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, metalness: 0, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45), ...o });
}
const sphereGeo = new THREE.SphereGeometry(1, 28, 20);
export function ball(r, material, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(sphereGeo, material);
  m.scale.set(r * sx, r * sy, r * sz);
  return m;
}
export function capsule(r, len, material) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), material);
}
export function at(obj, x, y, z = 0) { obj.position.set(x, y, z); return obj; }
export function group(...kids) { const g = new THREE.Group(); for (const k of kids) g.add(k); return g; }

// Make every mesh under obj cast and receive shadows (sprites and glows are skipped).
export function shadows(obj) {
  obj.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}
