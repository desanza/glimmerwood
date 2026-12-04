// Screen + texture-baking helpers.
// The world is laid out in "logical" units: the camera always shows 1280 x 720 of them.
// The Phaser canvas is 1920 x 1080 on desktop (camera zoom 1.5) so everything stays sharp,
// and 1280 x 720 on phones (zoom 1) to keep it fast.
export const VIEW_W = 1280;
export const VIEW_H = 720;

const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const isMobile = isTouch && Math.min(screen.width, screen.height) < 900;
const lowres = /[?&]lowres/.test(location.search);
export const ZOOM = isMobile || lowres ? 1 : 1.5;

// On desktop the canvas is made exactly as large as the game appears on screen (up to 1080 lines),
// so one canvas pixel is one screen pixel and nothing is blurred by the browser scaling it.
// Phones and ?lowres keep a fixed 1280 x 720 canvas.
const fixedSize = isMobile || lowres || /[?&]fixedcanvas/.test(location.search);
export function fitSize() {
  if (fixedSize) return { gw: Math.round(VIEW_W * ZOOM), gh: Math.round(VIEW_H * ZOOM), zoom: ZOOM };
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, window.innerWidth) * dpr, h = Math.max(180, window.innerHeight) * dpr;
  const gh = Math.max(450, Math.min(1080, Math.round(Math.min(h, (w * 9) / 16))));
  return { gw: Math.round((gh * 16) / 9), gh, zoom: gh / VIEW_H };
}
const first = fitSize();

export const view = {
  isTouch, isMobile,
  zoom: first.zoom,
  artScale: ZOOM,           // pixels per logical unit for crisp baked art
  gameW: first.gw,
  gameH: first.gh,
  lowFx: isMobile,
};

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Bake a drawing into an offscreen canvas. drawFn draws in logical units (0..w, 0..h).
// The canvas remembers its logical size (lw, lh), bake scale (s) and anchor (ox, oy).
export function bake(w, h, drawFn, scale = view.artScale) {
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  g.lineJoin = 'round'; g.lineCap = 'round';
  drawFn(g);
  c.lw = w; c.lh = h; c.s = scale; c.ox = 0; c.oy = 0;
  return c;
}

// Register (or replace) a baked canvas as a Phaser texture.
const meta = new Map();
export function addTex(scene, key, canvas) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
  meta.set(key, { s: canvas.s || 1, ox: canvas.ox || 0, oy: canvas.oy || 0, lw: canvas.lw || canvas.width, lh: canvas.lh || canvas.height });
  return key;
}
export function texMeta(key) { return meta.get(key) || { s: 1, ox: 0, oy: 0, lw: 1, lh: 1 }; }

// Create an Image from a baked texture at logical size, anchored at the texture's (ox, oy).
export function bimg(scene, x, y, key) {
  const m = texMeta(key);
  const im = scene.add.image(x, y, key);
  im.setScale(1 / m.s);
  im.setOrigin(m.ox / m.lw, m.oy / m.lh);
  im.baseScale = 1 / m.s;
  return im;
}
export function bsprite(scene, x, y, key, frame) {
  const m = texMeta(key);
  if (frame === undefined && scene.textures.get(key).has(0)) frame = 0;
  const sp = scene.add.sprite(x, y, key, frame);
  sp.setScale(1 / m.s);
  sp.setOrigin(m.ox / m.lw, m.oy / m.lh);
  sp.baseScale = 1 / m.s;
  return sp;
}

// Point a zoomed camera so that the top-left of the visible area is world (x, y).
export function setCamTopLeft(cam, x, y) {
  cam.centerOn(x + VIEW_W / 2, y + VIEW_H / 2);
}
