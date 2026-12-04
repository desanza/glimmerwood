// Glimmerwood: boot Phaser, wire up input + audio unlock, register scenes.
import { view, fitSize, setCamTopLeft } from './engine/view.js';
import { input } from './engine/input.js';
import { sound } from './game/sound.js';
import { registerExtraLevels } from './game/levels2.js';
import { BootScene } from './scenes/boot.js';
import { TitleScene, SelectScene, ResultsScene } from './scenes/menus.js';
import { PlayScene } from './scenes/play.js';
import { HUDScene } from './scenes/hud.js';

if (/[?&]timing/.test(location.search)) console.log(`@@main start (page ${Math.round(performance.now())})`);
registerExtraLevels();
if (view.isTouch) document.body.classList.add('is-touch');
input.attach(document.getElementById('touch'));
input.onFirstGesture = () => sound.unlock();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: view.gameW,
  height: view.gameH,
  backgroundColor: '#1a1030',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false, roundPixels: false, powerPreference: 'high-performance' },
  audio: { noAudio: true },
  input: { keyboard: false, gamepad: false, mouse: true, touch: true },
  fps: { target: 60, smoothStep: true },
  banner: false,
  scene: [BootScene, TitleScene, SelectScene, PlayScene, HUDScene, ResultsScene],
});
game.events.on('prestep', () => input.poll());

// Keep the canvas pixel-for-pixel with the screen when the window changes size or goes fullscreen.
let refitT = 0;
function refit() {
  const f = fitSize();
  if (f.gw === view.gameW && f.gh === view.gameH) return;
  view.gameW = f.gw; view.gameH = f.gh; view.zoom = f.zoom;
  game.scale.setGameSize(f.gw, f.gh);
  for (const s of game.scene.getScenes(false)) {
    const cam = s.cameras && s.cameras.main;
    if (!cam) continue;
    cam.setSize(f.gw, f.gh);
    cam.setZoom(view.zoom);
    if (s.scene.key !== 'Play') setCamTopLeft(cam, 0, 0);
  }
}
const queueRefit = () => { clearTimeout(refitT); refitT = setTimeout(refit, 120); };
window.addEventListener('resize', queueRefit);
document.addEventListener('fullscreenchange', queueRefit);

// F toggles fullscreen (the whole page, so the touch buttons stay on top)
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyF' || e.repeat) return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
});
window.__game = game;
