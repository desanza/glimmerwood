// Thin wrapper so the game never breaks if audio is missing or still loading.
let audio = null;
const pending = [];
(/[?&]noaudio/.test(location.search) ? Promise.reject(new Error('off')) : import('../audio/audio.js'))
  .then((m) => { audio = m.audio; for (const f of pending.splice(0)) f(); })
  .catch(() => { /* audio optional */ });

const safe = (fn, fallback) => { try { return fn(); } catch (e) { return fallback; } };

export const sound = {
  unlock() { if (audio) safe(() => audio.unlock()); else pending.push(() => safe(() => audio.unlock())); },
  get ready() { return !!(audio && safe(() => audio.ready, false)); },
  sfx(name, opts) { if (audio) safe(() => audio.sfx(name, opts)); },
  loop(name, on, opts) { if (audio) safe(() => audio.loop(name, on, opts)); },
  playMusic(id, opts) {
    if (audio) safe(() => audio.playMusic(id, opts));
    else pending.push(() => safe(() => audio.playMusic(id, opts)));
  },
  stopMusic(opts) { if (audio) safe(() => audio.stopMusic(opts)); },
  musicBeat() { return audio ? safe(() => audio.musicBeat(), -1) : -1; },
  musicInfo(id) { return audio ? safe(() => audio.musicInfo(id), null) : null; },
  currentMusic() { return audio ? safe(() => audio.currentMusic(), null) : null; },
  setMuted(m) { if (audio) safe(() => audio.setMuted(m)); },
  isMuted() { return audio ? safe(() => audio.isMuted(), false) : false; },
  duck(a, s) { if (audio) safe(() => audio.duck(a, s)); },
  setVolume(v) { if (audio) safe(() => audio.setVolume(v)); },
};
