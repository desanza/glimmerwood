// Photographs used by the scenery: sky panoramas and surface textures. All are CC0 (public domain)
// from Poly Haven; see assets/textures/LICENSES.txt. They load in the background from the moment
// this module is imported. Everything that uses them falls back to hand-painted art when a picture
// is missing or not ready yet.
const FILES = {
  sky_sunset: 'sky_sunset.jpg', sky_night: 'sky_night.jpg', sky_dusk: 'sky_dusk.jpg',
  rock: 'rock.jpg', rock_n: 'rock_n.jpg', stone: 'stone.jpg', stone_n: 'stone_n.jpg',
  moss: 'moss.jpg', moss_n: 'moss_n.jpg', bark: 'bark.jpg', bark_n: 'bark_n.jpg', planks: 'planks.jpg', planks_n: 'planks_n.jpg',
};
const got = {};
let loading = null, count = 0;

// Starts the downloads (once) and resolves when all have loaded or failed.
export function loadScenery() {
  if (loading) return loading;
  if (typeof Image === 'undefined' || /[?&](art2d|nophotos)/.test(location.search)) return (loading = Promise.resolve(false));
  loading = Promise.all(Object.entries(FILES).map(([key, file]) => new Promise((resolve) => {
    const im = new Image();
    im.decoding = 'async';
    // decode ahead of time, so the first use does not stall a frame
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { got[key] = im; count++; resolve(true); });
    im.onerror = () => resolve(false);
    im.src = new URL(`../../assets/textures/${file}`, import.meta.url).href;
  }))).then(() => count > 0);
  // never hold a level back for long: on a stalled connection the game starts with its painted art,
  // and pictures that arrive later are used from the next level on
  loading = Promise.race([loading, new Promise((resolve) => setTimeout(() => resolve(count > 0), 12000))]);
  return loading;
}
// the loaded picture, or null
export const photo = (key) => got[key] || null;
// how many pictures are in (used to rebuild cached art once they arrive)
export const photoCount = () => count;

loadScenery();
