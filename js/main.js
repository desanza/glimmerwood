// Glimmerwood: boot Phaser, wire up input + audio unlock, register scenes.
import { view } from './engine/view.js';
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

// F toggles fullscreen (the whole page, so the touch buttons stay on top)
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyF' || e.repeat) return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
});
window.__game = game;
