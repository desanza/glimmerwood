// Glimmerwood audio. Sound effects are synthesized live with WebAudio. Music is recorded: one MP3
// per song id in assets/music (all CC0, see LICENSES.txt there), with the older synthesized songs
// kept as the stand-in while a file loads or if it cannot be loaded. No dependencies. Plain ES module.
//
// Music ids: 'title', 'forest', 'canopy', 'tense', 'chase', 'boss', 'coast', 'crypt' (looping recordings) and
// 'results' (a short fanfare, played once). 'groove' is still the synthesized song.
// playMusic(id) crossfades to the new track; asking for the track that is already playing does nothing.
//
// Behaviour notes for the game code:
// - Every method is safe to call at any time. Before unlock() (or without WebAudio) they do
//   nothing and never throw. One convenience: playMusic() called before the first unlock() is
//   remembered and starts as soon as unlock() creates the AudioContext.
// - musicInfo() works before unlock (pure data), so levels can read beats/sections at load time.
// - musicBeat(): beat 0 = song start, from the AudioContext clock minus output latency, so it pauses
//   while the tab is hidden. Looping songs wrap to [0, bars*4). The non-looping 'groove' song keeps
//   counting past its last beat (288) after the final hit; currentMusic() stays 'groove' until
//   stopMusic()/playMusic() is called. Right after playMusic(id, {fromBeat}) it reports fromBeat
//   (never less) until the audio actually reaches that point.
// - duck(amount, seconds): music drops to (1 - amount) of its level, holds for `seconds`,
//   then recovers over ~0.35 s. 'win' ducks the music itself; 'roar' ducks it a little.

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : undefined;

const MAX_VOICES = 6;        // per sfx name
const LOOKAHEAD = 0.15;      // seconds of music scheduled ahead
const TICK_MS = 25;
const MUSIC_TRIM = 0.8;       // song level into the music bus

let ctx = null;              // AudioContext (created lazily in unlock)
let B = null;                // buses
let NZ = null;               // noise buffers
let DRIVE = null;            // distortion curve
let M = null;                // playing song instance
let pendingMusic = null;     // playMusic() requested before unlock
let autoSuspended = false;   // suspended by visibilitychange
let primed = false;
let duckState = { level: 1, until: 0 };
let warnings = 0;
const vol = { master: 1, music: 0.55, sfx: 0.85 };
let muted = false;
const active = new Map();    // sfx name -> live voices
const loops = new Map();     // loop name -> { v, base }

// ---------------------------------------------------------------------------------------------
// small helpers
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
function warn(e) { if (warnings++ < 8 && typeof console !== 'undefined') console.warn('[audio]', e); }

// ---------------------------------------------------------------------------------------------
// graph setup
function init() {
  ctx = new AC({ latencyHint: 'interactive' });
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };

  const pre = g(1);
  const comp = ctx.createDynamicsCompressor();        // glue + limiter
  comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 10;
  comp.attack.value = 0.002; comp.release.value = 0.2;
  const clip = ctx.createWaveShaper();                // brick-wall safety: output never exceeds ~0.94
  clip.curve = softClip(); clip.oversample = 'none';
  const master = g(muted ? 0 : vol.master);
  pre.connect(comp); comp.connect(clip); clip.connect(master); master.connect(ctx.destination);

  const rev = ctx.createConvolver();
  rev.buffer = makeIR(1.8);
  const revOut = g(0.75);
  rev.connect(revOut); revOut.connect(pre);

  const sfxDry = g(vol.sfx), sfxWet = g(vol.sfx);
  sfxDry.connect(pre); sfxWet.connect(rev);
  const musDry = g(vol.music), musWet = g(vol.music);
  const duckDry = g(1), duckWet = g(1);
  musDry.connect(duckDry); duckDry.connect(pre);
  musWet.connect(duckWet); duckWet.connect(rev);

  B = { pre, comp, clip, master, rev, sfx: { dry: sfxDry, wet: sfxWet }, mus: { dry: musDry, wet: musWet }, duck: [duckDry, duckWet] };
  NZ = makeNoise();
  DRIVE = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; DRIVE[i] = Math.tanh(2.6 * x) / Math.tanh(2.6); }
  setInterval(tick, TICK_MS);
}

function softClip() {
  const n = 2048, c = new Float32Array(n), k = 0.8, h = 0.17;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = a < k ? x : Math.sign(x) * (k + h * Math.tanh((a - k) / h));
  }
  return c;
}

function makeIR(sec) {
  const sr = ctx.sampleRate, len = Math.floor(sr * sec), pre = Math.floor(sr * 0.012);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre);
      const env = Math.pow(1 - x, 1.6) * Math.exp(-4.2 * x);
      const a = 0.8 - 0.62 * x;                     // darker as it decays
      lp += a * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * env;
    }
  }
  return buf;
}

function makeNoise() {
  const sr = ctx.sampleRate, n = sr * 2;
  const w = ctx.createBuffer(1, n, sr), p = ctx.createBuffer(1, n, sr), b = ctx.createBuffer(1, n, sr);
  const W = w.getChannelData(0), P = p.getChannelData(0), R = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 2 - 1;
    W[i] = x;
    b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
    b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
    P[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
    last = (last + 0.02 * x) / 1.02; R[i] = last * 3.5;
  }
  return { white: w, pink: p, brown: b };
}

// ---------------------------------------------------------------------------------------------
// voices: a voice owns its nodes and disconnects them all when its last source has ended
function voice(dest, level, pan, rev) {
  const out = ctx.createGain(); out.gain.value = level;
  const v = { out, nodes: [out], srcs: [], n: 0, end: 0, dead: false, panner: null, dest, level, _sub: null };
  let tail = out;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    out.connect(p); v.nodes.push(p); v.panner = p; tail = p;
  }
  tail.connect(dest.dry);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; tail.connect(s); s.connect(dest.wet); v.nodes.push(s); }
  return v;
}
// destination for instruments played inside an sfx voice (dry through the voice, wet to the bus)
function sub(v) {
  if (!v._sub) {
    const w = ctx.createGain(); w.gain.value = v.level; w.connect(v.dest.wet); v.nodes.push(w);
    v._sub = { dry: v.out, wet: w };
  }
  return v._sub;
}
function finish(v) {
  if (v.dead) return;
  v.dead = true;
  for (const n of v.nodes) { try { n.disconnect(); } catch (_) { /* already gone */ } }
  v.nodes.length = 0; v.srcs.length = 0;
}
function src(v, node, t0, t1, offset) {
  v.n++; v.nodes.push(node); v.srcs.push(node);
  if (t1 !== Infinity) v.end = Math.max(v.end, t1);
  node.onended = () => { if (--v.n <= 0) finish(v); };
  if (offset !== undefined) node.start(t0, offset); else node.start(t0);
  if (t1 !== Infinity) node.stop(t1);
  return node;
}
function osc(v, type, f, t0, t1) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.value = f; o.frequency.setValueAtTime(f, t0);
  return src(v, o, t0, t1);
}
function noise(v, kind, t0, t1, rate = 1) {
  const s = ctx.createBufferSource(); s.buffer = NZ[kind]; s.loop = true; s.playbackRate.value = rate;
  return src(v, s, t0, t1, Math.random() * 1.5);
}
function gain(v, val = 0) { const g = ctx.createGain(); g.gain.value = val; v.nodes.push(g); return g; }
function filt(v, type, f, Q = 0.707) {
  const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; v.nodes.push(b); return b;
}
// percussive envelope (never ramps exponentially to 0)
function env(p, t, peak, a, d) {
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(Math.max(0.0002, peak), t + a);
  p.exponentialRampToValueAtTime(0.0001, t + a + d);
}
// sustained envelope: attack, decay to sus*peak, hold until t+dur, release r. returns end time
function envS(p, t, peak, a, dur, r, sus = 0.8, d = 0.1) {
  peak = Math.max(0.0002, peak);
  const s = Math.max(0.0001, peak * sus);
  const tA = t + Math.min(a, Math.max(0.003, dur * 0.8));
  const tD = Math.max(tA + 0.001, Math.min(t + dur, tA + d));
  const tE = Math.max(tD + 0.001, t + dur);
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, tA);
  p.exponentialRampToValueAtTime(s, tD);
  p.setValueAtTime(s, tE);
  p.exponentialRampToValueAtTime(0.0001, tE + r);
  return tE + r;
}
// amplitude-modulation stage (keeps the envelope in charge of the final level)
function amStage(v, t, end, am, into) {
  const a = gain(v, 1 - am.depth), l = osc(v, am.type || 'sine', am.rate, t, end), lg = gain(v, am.depth);
  l.connect(lg); lg.connect(a.gain); a.connect(into);
  return a;
}
// oscillator blip with optional pitch glide / lowpass / AM. returns the oscillator
function tone(v, type, f0, t, o = {}) {
  const { to, glide, peak = 0.5, a = 0.003, d = 0.15, lp, am, out } = o;
  const end = t + a + d + 0.03;
  const os = osc(v, type, Math.max(1, f0), t, end);
  if (to) os.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + (glide || a + d));
  const g = gain(v); env(g.gain, t, peak, a, d); g.connect(out || v.out);
  let head = am ? amStage(v, t, end, am, g) : g;
  if (lp) { const f = filt(v, 'lowpass', lp, 0.8); f.connect(head); head = f; }
  os.connect(head);
  return os;
}
// filtered noise burst. returns { f: filter, g: env gain }
function hiss(v, kind, t, o = {}) {
  const { type = 'bandpass', f = 1000, to, glide, Q = 1, peak = 0.5, a = 0.002, d = 0.1, am, out, rate = 1 } = o;
  const end = t + a + d + 0.03;
  const n = noise(v, kind, t, end, rate), fl = filt(v, type, f, Q), g = gain(v);
  if (to) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + (glide || a + d)); }
  env(g.gain, t, peak, a, d); g.connect(out || v.out);
  const head = am ? amStage(v, t, end, am, g) : g;
  n.connect(fl); fl.connect(head);
  return { f: fl, g };
}
// 2-operator FM bell / mallet
function fm(v, f, t, o = {}) {
  const { ratio = 3.5, index = 1.5, idxDecay = 0.8, peak = 0.4, d = 1.2, a = 0.002, out } = o;
  const end = t + a + d + 0.03, depth = f * ratio * index;
  const c = osc(v, 'sine', f, t, end), m = osc(v, 'sine', f * ratio, t, Math.min(end, t + idxDecay + 0.05));
  const mg = gain(v), g = gain(v);
  mg.gain.setValueAtTime(depth, t); mg.gain.exponentialRampToValueAtTime(Math.max(0.01, depth * 0.03), t + idxDecay);
  m.connect(mg); mg.connect(c.frequency);
  env(g.gain, t, peak, a, d); c.connect(g); g.connect(out || v.out);
  return c;
}
function wobble(v, o, t, dur, rate, depth) {
  const l = osc(v, 'sine', rate, t, t + dur), g = gain(v, depth); l.connect(g); g.connect(o.frequency);
}
// several short noise grains through one source (crumbles, debris)
function grains(v, t, span, n, lo, hi, peak) {
  const times = Array.from({ length: n }, () => rnd(0, span)).sort((x, y) => x - y);
  const plan = []; let last = t;
  times.forEach((dt, i) => {
    const s = Math.max(t + dt, last + 0.004), d = rnd(0.015, 0.05);
    plan.push([s, d, peak * (1 - i / (n + 2)) * rnd(0.5, 1), rnd(lo, hi)]); last = s + 0.002 + d;
  });
  const s0 = noise(v, 'white', t, last + 0.03), f = filt(v, 'bandpass', lo, 2.2), g = gain(v);
  g.gain.setValueAtTime(0.0001, t);
  for (const [s, d, pk, fr] of plan) {
    f.frequency.setValueAtTime(fr, s);
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(Math.max(0.0002, pk), s + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.002 + d);
  }
  s0.connect(f); f.connect(g); g.connect(v.out);
}
// silent source that keeps an sfx voice alive while sub-instruments ring
function hold(v, t0, t1) { const o = osc(v, 'sine', 1, t0, t1), z = gain(v, 0); o.connect(z); z.connect(v.out); }

// ---------------------------------------------------------------------------------------------
// music instruments: fn(dest, time, midi|midi[], durationSeconds, velocity)
const INS = {
  kick(d, t, n, dur, vel) {
    const v = voice(d, 0.95 * vel, 0, 0);
    const o = osc(v, 'sine', 170, t, t + 0.42);
    o.frequency.exponentialRampToValueAtTime(56, t + 0.07); o.frequency.exponentialRampToValueAtTime(42, t + 0.38);
    const g = gain(v); env(g.gain, t, 1, 0.002, 0.36); o.connect(g); g.connect(v.out);
    tone(v, 'triangle', 330, t, { to: 85, glide: 0.06, peak: 0.35, a: 0.001, d: 0.06 });
    hiss(v, 'white', t, { type: 'highpass', f: 2500, Q: 0.7, peak: 0.22, a: 0.001, d: 0.012 });
  },
  snare(d, t, n, dur, vel) {
    const v = voice(d, 0.4 * vel, 0, 0.12);
    hiss(v, 'white', t, { type: 'highpass', f: 1400, Q: 0.7, peak: 0.8, a: 0.001, d: 0.16 });
    tone(v, 'triangle', 220, t, { to: 150, glide: 0.08, peak: 0.6, a: 0.001, d: 0.09 });
  },
  clap(d, t, n, dur, vel) {
    const v = voice(d, 0.42 * vel, 0, 0.22);
    const s = noise(v, 'white', t, t + 0.3), f = filt(v, 'bandpass', 1150, 0.9), g = gain(v), p = g.gain;
    p.setValueAtTime(0.0001, t);
    for (let k = 0; k < 3; k++) { const s0 = t + k * 0.011; p.linearRampToValueAtTime(1, s0 + 0.001); p.exponentialRampToValueAtTime(0.15, s0 + 0.01); }
    p.linearRampToValueAtTime(0.9, t + 0.035); p.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s.connect(f); f.connect(g); g.connect(v.out);
  },
  hat(d, t, n, dur, vel) { const v = voice(d, 0.15 * vel, 0, 0.03); hiss(v, 'white', t, { type: 'highpass', f: 7500, Q: 0.8, peak: 1, a: 0.001, d: 0.04 }); },
  ohat(d, t, n, dur, vel) { const v = voice(d, 0.11 * vel, 0, 0.08); hiss(v, 'white', t, { type: 'highpass', f: 6500, Q: 0.8, peak: 1, a: 0.002, d: 0.24 }); },
  shk(d, t, n, dur, vel) { const v = voice(d, 0.12 * vel, 0, 0.05); hiss(v, 'white', t, { f: 6000, Q: 1.2, peak: 1, a: 0.012, d: 0.05 }); },
  rim(d, t, n, dur, vel) {
    const v = voice(d, 0.26 * vel, 0, 0.12);
    tone(v, 'sine', 1650, t, { peak: 0.8, a: 0.001, d: 0.03 }); hiss(v, 'white', t, { f: 3000, Q: 2, peak: 0.5, a: 0.001, d: 0.015 });
  },
  conga(d, t, n, dur, vel) {
    const v = voice(d, 0.3 * vel, 0.25, 0.12);
    tone(v, 'sine', 430, t, { to: 330, glide: 0.04, peak: 1, a: 0.002, d: 0.17 }); hiss(v, 'white', t, { f: 2200, Q: 1.5, peak: 0.25, a: 0.001, d: 0.02 });
  },
  congaL(d, t, n, dur, vel) {
    const v = voice(d, 0.32 * vel, -0.25, 0.12);
    tone(v, 'sine', 300, t, { to: 215, glide: 0.05, peak: 1, a: 0.002, d: 0.22 }); hiss(v, 'white', t, { f: 1800, Q: 1.5, peak: 0.2, a: 0.001, d: 0.02 });
  },
  tom(d, t, n, dur, vel) {
    const f = mtof(n || 45), v = voice(d, 0.5 * vel, 0, 0.15);
    tone(v, 'sine', f * 1.7, t, { to: f, glide: 0.12, peak: 1, a: 0.002, d: 0.32 });
    hiss(v, 'white', t, { type: 'lowpass', f: 1800, peak: 0.25, a: 0.001, d: 0.03 });
  },
  timp(d, t, n, dur, vel) {
    const f = mtof(n || 36), v = voice(d, 0.6 * vel, 0, 0.25);
    tone(v, 'sine', f * 1.25, t, { to: f, glide: 0.15, peak: 1, a: 0.003, d: 0.7 });
    tone(v, 'triangle', f * 2.02, t, { peak: 0.25, a: 0.002, d: 0.25 });
    hiss(v, 'brown', t, { type: 'lowpass', f: 700, peak: 0.5, a: 0.001, d: 0.08 });
  },
  crash(d, t, n, dur, vel) {
    const v = voice(d, 0.2 * vel, 0, 0.3);
    hiss(v, 'white', t, { type: 'highpass', f: 3500, Q: 0.6, peak: 1, a: 0.002, d: 1.6 });
    hiss(v, 'white', t, { f: 8000, Q: 1.5, peak: 0.6, a: 0.001, d: 0.9 });
  },
  riser(d, t, n, dur, vel) {
    const v = voice(d, 0.12 * vel, 0, 0.35);
    const s = noise(v, 'white', t, t + dur + 0.1), f = filt(v, 'bandpass', 300, 2.5), g = gain(v);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    s.connect(f); f.connect(g); g.connect(v.out);
  },
  // marimba-ish mallet
  mal(d, t, m, dur, vel) {
    const v = voice(d, 0.34 * vel, 0, 0.2);
    fm(v, mtof(m), t, { ratio: 4, index: 1.1, idxDecay: 0.05, peak: 1, d: clamp(1.0 - (m - 60) * 0.025, 0.25, 1.2) });
  },
  // kalimba: slightly inharmonic tine, longer ring
  kal(d, t, m, dur, vel) {
    const f = mtof(m), v = voice(d, 0.26 * vel, 0, 0.35);
    fm(v, f, t, { ratio: 5.4, index: 0.6, idxDecay: 0.1, peak: 1, d: clamp(1.3 - (m - 60) * 0.03, 0.3, 1.5) });
    tone(v, 'sine', f * 2, t, { peak: 0.12, a: 0.002, d: 0.15 });
  },
  bell(d, t, m, dur, vel) { const v = voice(d, 0.2 * vel, 0, 0.45); fm(v, mtof(m), t, { ratio: 3.5, index: 1.6, idxDecay: 1.1, peak: 1, d: 1.5 }); },
  bass(d, t, m, dur, vel) {
    const f = mtof(m), v = voice(d, 0.5 * vel, 0, 0.03), g = gain(v);
    const end = envS(g.gain, t, 1, 0.004, dur, 0.07, 0.55, 0.15);
    const lp = filt(v, 'lowpass', f * 2.2, 5);
    lp.frequency.setValueAtTime(Math.min(f * 14, 4000), t); lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.14);
    const s1 = osc(v, 'sawtooth', f, t, end + 0.02), s2 = osc(v, 'sine', f, t, end + 0.02), sg = gain(v, 0.6);
    s1.connect(lp); lp.connect(g); s2.connect(sg); sg.connect(g); g.connect(v.out);
  },
  sbass(d, t, m, dur, vel) {   // soft, round bass
    const f = mtof(m), v = voice(d, 0.42 * vel, 0, 0.05), g = gain(v);
    const end = envS(g.gain, t, 1, 0.012, dur, 0.18, 0.75, 0.3);
    const lp = filt(v, 'lowpass', f * 3, 0.7);
    const s1 = osc(v, 'triangle', f, t, end + 0.02), s2 = osc(v, 'sine', f, t, end + 0.02);
    s1.connect(lp); lp.connect(g); s2.connect(g); g.connect(v.out);
  },
  dbass(d, t, m, dur, vel) {   // driven bass for the boss
    const f = mtof(m), v = voice(d, 0.34 * vel, 0, 0.03), g = gain(v);
    const end = envS(g.gain, t, 1, 0.004, dur, 0.06, 0.7, 0.1);
    const lp = filt(v, 'lowpass', f * 3, 4), ws = ctx.createWaveShaper(); ws.curve = DRIVE; v.nodes.push(ws);
    lp.frequency.setValueAtTime(Math.min(f * 16, 3500), t); lp.frequency.exponentialRampToValueAtTime(f * 3, t + 0.12);
    const s1 = osc(v, 'sawtooth', f, t, end + 0.02), s2 = osc(v, 'square', f / 2, t, end + 0.02), sg = gain(v, 0.5);
    s1.connect(lp); s2.connect(sg); sg.connect(lp); lp.connect(ws); ws.connect(g); g.connect(v.out);
  },
  // ocarina / flute: triangle core, delayed vibrato, breath chiff
  flute(d, t, m, dur, vel) {
    const f = mtof(m), v = voice(d, 0.2 * vel, 0, 0.3), g = gain(v);
    const end = envS(g.gain, t, 1, 0.035, dur, 0.12, 0.8, 0.1) + 0.02;
    const o = osc(v, 'triangle', f, t, end), lp = filt(v, 'lowpass', f * 3, 0.5);
    o.connect(lp); lp.connect(g);
    const o2 = osc(v, 'sine', f * 2, t, end), g2 = gain(v, 0.12); o2.connect(g2); g2.connect(g);
    if (dur > 0.3) {
      const l = osc(v, 'sine', 5.3, t, end), lg = gain(v);
      lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.15); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.4);
      l.connect(lg); lg.connect(o.frequency);
    }
    hiss(v, 'white', t, { f: f * 2, Q: 2, peak: 0.25, a: 0.012, d: 0.06, out: g });
  },
  pad(d, t, notes, dur, vel) {
    const v = voice(d, 0.05 * vel, 0, 0.55), a = Math.min(0.45, dur * 0.4), g = gain(v);
    const end = envS(g.gain, t, 1, a, dur, 0.9, 0.85, 0.3) + 0.02;
    const lp = filt(v, 'lowpass', 900, 0.6);
    lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(1500, t + a + 0.2); lp.frequency.linearRampToValueAtTime(800, end);
    lp.connect(g); g.connect(v.out);
    for (const m of notes) for (const det of [-7, 7]) { const o = osc(v, 'sawtooth', mtof(m), t, end); o.detune.value = det; o.connect(lp); }
  },
  dpad(d, t, notes, dur, vel) {   // dark choir-ish pad
    const v = voice(d, 0.055 * vel, 0, 0.5), g = gain(v);
    const end = envS(g.gain, t, 1, 0.25, dur, 0.6, 0.9, 0.2) + 0.02;
    const bp = filt(v, 'bandpass', 700, 0.9), lp = filt(v, 'lowpass', 1600, 0.5);
    bp.connect(g); lp.connect(g); g.connect(v.out);
    for (const m of notes) for (const det of [-9, 9]) { const o = osc(v, 'sawtooth', mtof(m), t, end); o.detune.value = det; o.connect(bp); o.connect(lp); }
  },
  brass(d, t, notes, dur, vel) {
    const v = voice(d, 0.075 * vel, 0, 0.25), g = gain(v);
    const end = envS(g.gain, t, 1, 0.015, dur, 0.12, 0.7, 0.12) + 0.02;
    const lp = filt(v, 'lowpass', 1600, 1.2);
    lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(3500, t + 0.04); lp.frequency.exponentialRampToValueAtTime(1600, t + 0.2);
    lp.connect(g); g.connect(v.out);
    for (const m of [].concat(notes)) for (const det of [-6, 6]) { const o = osc(v, 'sawtooth', mtof(m), t, end); o.detune.value = det; o.connect(lp); }
  },
  blead(d, t, m, dur, vel) { INS.brass(d, t, [m, m - 12], dur, vel * 1.25); },
  lead(d, t, m, dur, vel) {   // bright square/saw lead with vibrato
    const f = mtof(m), v = voice(d, 0.075 * vel, 0, 0.25), g = gain(v);
    const end = envS(g.gain, t, 1, 0.008, dur, 0.1, 0.7, 0.1) + 0.02;
    const lp = filt(v, 'lowpass', 2000, 1.5);
    lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(2000, t + 0.15);
    const o1 = osc(v, 'square', f, t, end), o2 = osc(v, 'sawtooth', f, t, end); o2.detune.value = 8;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(v.out);
    if (dur > 0.25) {
      const l = osc(v, 'sine', 5.6, t, end), lg = gain(v);
      lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.12); lg.gain.linearRampToValueAtTime(f * 0.008, t + 0.35);
      l.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    }
  },
  clav(d, t, notes, dur, vel) {   // funky chop / plucky ostinato
    const v = voice(d, 0.075 * vel, 0, 0.1), len = Math.min(Math.max(dur, 0.06), 0.16), g = gain(v);
    env(g.gain, t, 1, 0.002, len);
    const lp = filt(v, 'lowpass', 3000, 4);
    lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + len);
    lp.connect(g); g.connect(v.out);
    for (const m of [].concat(notes)) { const o = osc(v, 'square', mtof(m), t, t + len + 0.04); o.connect(lp); }
  },
  str(d, t, m, dur, vel) {   // staccato strings ostinato
    const f = mtof(m), v = voice(d, 0.06 * vel, 0, 0.2), g = gain(v);
    const end = envS(g.gain, t, 1, 0.006, Math.min(dur, 0.12), 0.08, 0.6, 0.05) + 0.02;
    const lp = filt(v, 'lowpass', 2400, 0.8);
    for (const det of [-8, 8]) { const o = osc(v, 'sawtooth', f, t, end); o.detune.value = det; o.connect(lp); }
    lp.connect(g); g.connect(v.out);
  },
};

// ---------------------------------------------------------------------------------------------
// songs: compiled into 16th-note step lists [instrument, note(s), lengthInSteps, velocity]
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function nm(s) {
  const m = /^([a-g])([#b]?)(\d)$/.exec(s);
  if (!m) throw new Error('bad note ' + s);
  return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const chord = (s) => s.trim().split(/\s+/).map(nm);
// melody text: tokens of `unit` 16ths each. note = 'c5' 'f#4' 'bb3', '-' = hold, '.' = rest, '|' = bar line (ignored)
function parseLine(str, unit) {
  const out = []; let pos = 0, last = null;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') continue;
    if (tok === '-') { if (last) last[2] += unit; } else if (tok === '.') last = null; else { last = [pos, nm(tok), unit]; out.push(last); }
    pos += unit;
  }
  return out;
}
// drum text: one char per 16th. X = 1, x = 0.72, o = 0.45, anything else = rest
function pat(str) {
  const out = []; let i = 0;
  for (const ch of str) { if (ch === ' ') continue; const v = ch === 'X' ? 1 : ch === 'x' ? 0.72 : ch === 'o' ? 0.45 : 0; if (v) out.push([i, v]); i++; }
  return out;
}
function builder(bars) {
  const steps = Array.from({ length: bars * 16 }, () => []);
  const put = (i, ev) => { if (i >= 0 && i < steps.length) steps[i].push(ev); };
  return {
    steps,
    at(bar, st, ins, note, len = 1, vel = 1) { put(bar * 16 + st, [ins, note, len, vel]); },
    drum(bar, map, scale = 1) { for (const k in map) for (const [st, v] of pat(map[k])) put(bar * 16 + st, [k, 0, 1, v * scale]); },
    line(bar, ins, str, unit = 2, vel = 1, tr = 0) { for (const [st, m, len] of parseLine(str, unit)) put(bar * 16 + st, [ins, m + tr, len, vel]); },
  };
}
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
function arp(b, bar, ins, tones, vel, from = 0, to = 8) {
  for (let k = from; k < to; k++) b.at(bar, k * 2, ins, tones[ARP[k] % tones.length], 2, k % 2 ? vel * 0.75 : vel);
}

const SONG_DEFS = {
  title: {
    bpm: 90, bars: 16, loop: true, key: 'F', mode: 'major', root: 5,
    sections: [['intro', 0, 4], ['theme', 4, 8], ['bridge', 12, 4]],
    compose(b) {
      const CH = { F: chord('f3 a3 c4 e4'), Am: chord('g3 a3 c4 e4'), Bb: chord('f3 a3 bb3 d4'), Cs: chord('f3 g3 c4'), C: chord('e3 g3 c4'),
        Dm: chord('f3 a3 c4 d4'), Gm: chord('f3 g3 bb3 d4'), C7: chord('e3 g3 bb3 c4') };
      const R = { F: 41, Am: 45, Bb: 46, Cs: 48, C: 48, Dm: 38, Gm: 43, C7: 36 };
      const prog = ['F', 'Am', 'Bb', 'C*', 'F', 'Dm', 'Gm', 'C7', 'F', 'Am', 'Bb', 'C', 'Bb', 'Am', 'Gm', 'C*'];
      prog.forEach((c, bar) => {
        const [c1, c2] = c === 'C*' ? ['Cs', 'C'] : [c, c];
        if (c1 !== c2) { b.at(bar, 0, 'pad', CH[c1], 8, 0.6); b.at(bar, 8, 'pad', CH[c2], 8, 0.6); } else b.at(bar, 0, 'pad', CH[c1], 16, 0.6);
        b.at(bar, 0, 'sbass', R[c1], 10, 0.8); b.at(bar, 10, 'sbass', R[c2] + 7, 6, 0.55);
        const v = bar < 4 ? 0.5 : 0.62;
        arp(b, bar, 'kal', CH[c1].map((n) => n + 12), v, 0, 4); arp(b, bar, 'kal', CH[c2].map((n) => n + 12), v, 4, 8);
        if (bar >= 4) { b.drum(bar, { shk: '..o...o...o...o.' }, 0.8); b.at(bar, 0, 'kick', 0, 1, 0.3); }
      });
      b.line(0, 'bell', 'c6 . e6 . d6 . c6 .', 8, 0.6);
      b.line(4, 'flute', 'a4 - - c5 f5 - e5 - | d5 - - - c5 - a4 - | bb4 - - d5 g5 - f5 - | e5 - - - - - . . | a4 - - c5 f5 - g5 - | e5 - - c5 - - a4 - | d5 - - c5 bb4 - a4 - | g4 - - - - - . .', 2, 0.9);
      b.line(12, 'bell', 'f5 - - - d5 - - - | c5 - - - e5 - - - | d5 - - - bb4 - g4 - | e5 - - - . . . .', 2, 0.7);
    },
  },

  forest: {
    bpm: 112, bars: 32, loop: true, key: 'C', mode: 'major', root: 0,
    sections: [['A1', 0, 8], ['A2', 8, 8], ['B1', 16, 8], ['B2', 24, 8]],
    compose(b) {
      const CH = { C: chord('c4 e4 g4'), Em: chord('b3 e4 g4'), F: chord('c4 f4 a4'), G: chord('b3 d4 g4'), Dm7: chord('c4 d4 f4 a4'), Am: chord('c4 e4 a4'), G7: chord('b3 d4 f4 g4') };
      const R = { C: 36, Em: 40, F: 41, G: 43, Dm7: 38, Am: 45, G7: 43 };
      const A = ['C', 'Em', 'F', 'G', 'C', 'Em', 'Dm7', 'G'], Bp = ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G7'];
      const BASS = [[0, 0, 3], [6, 0, 1], [8, 7, 2], [11, 12, 1], [12, 0, 2], [14, 7, 1]];
      [...A, ...A, ...Bp, ...Bp].forEach((c, bar) => {
        const sec = bar >> 3;
        for (const [st, iv, len] of BASS) b.at(bar, st, 'bass', R[c] + iv, len, st === 0 ? 1 : 0.75);
        b.at(bar, 0, 'pad', CH[c], 16, sec % 2 ? 0.6 : 0.45);
        b.drum(bar, { kick: 'X.....x.X.......', clap: '....x.......x...', shk: 'oxoxoxoxoxoxoxox' });
        if (sec >= 1) b.drum(bar, { ohat: '..............x.' });
        if (sec >= 2) b.drum(bar, { conga: '......x.....x.x.', congaL: '...x.......x....' });
        if (sec === 1) arp(b, bar, 'mal', CH[c].map((n) => n + 12), 0.45);
      });
      b.line(0, 'mal', 'g4 . c5 d5 e5 . g5 . | b5 . g5 e5 g5 - - . | c5 . f5 . a5 . g5 f5 | g5 - d5 - b4 - . . | g4 . c5 d5 e5 . g5 . | b5 . g5 e5 b4 - - . | d5 . f5 . a5 . c6 a5 | b5 - g5 - d5 - . .', 2, 1);
      b.line(8, 'flute', 'e5 - - - g5 - e5 - | g5 - - - b4 - - - | a5 - - - c6 - a5 - | g5 - - - d5 - - - | e5 - - - g5 - c6 - | b5 - - - g5 - e5 - | f5 - - - a5 - d5 - | d5 - - - - - . .', 2, 1);
      const FL = 'c5 . f5 . a5 - g5 - | . . . . . . . . | b4 . e5 . g5 - e5 - | . . . . . . . . | f5 . a5 . c6 - a5 - | b5 - a5 - g5 - d5 - | e5 - - - c5 - - - | . . . . . . . .';
      const MA = '. . . . . . . . | b4 d5 g5 d5 b4 d5 g5 . | . . . . . . . . | a4 c5 e5 c5 a4 c5 e5 . | . . . . . . . . | . . . . . . . . | . . . . . . . . | g4 b4 d5 f5 g5 f5 d5 b4';
      for (const bar of [16, 24]) { b.line(bar, 'flute', FL, 2, 1); b.line(bar, 'mal', MA, 2, 1); }
      b.line(24, 'bell', FL, 2, 0.45, 12);
      b.drum(31, { snare: '..........x.xxXX' }, 0.8);
      b.at(16, 0, 'crash', 0, 1, 0.6);
    },
  },

  chase: {
    bpm: 150, bars: 16, loop: true, key: 'A', mode: 'minor', root: 9,
    sections: [['drive', 0, 8], ['peak', 8, 8]],
    compose(b) {
      const T = { Am: chord('a4 c5 e5'), F: chord('a4 c5 f5'), G: chord('b4 d5 g5'), E: chord('g#4 b4 e5') };
      const R = { Am: 45, F: 41, G: 43, E: 40 };
      const OST = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1];
      ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'F', 'G', 'Am', 'Am', 'F', 'G', 'E', 'E'].forEach((c, bar) => {
        const peak = bar >= 8;
        for (let k = 0; k < 8; k++) b.at(bar, k * 2, 'bass', R[c] + (k % 2 ? 12 : 0), 1, k % 2 ? 0.7 : 1);
        OST.forEach((ix, st) => b.at(bar, st, 'clav', T[c][ix], 1, st % 4 === 0 ? 0.8 : 0.5));
        b.drum(bar, { kick: peak ? 'X...X...X...X.x.' : 'X...X...X..xX...', snare: '....X.......X...', hat: peak ? 'xoxoxoxoxoxoxoxo' : 'x.x.x.x.x.x.x.x.' });
        if (peak) b.at(bar, 0, 'pad', T[c].map((n) => n - 12), 16, 0.55);
      });
      b.at(0, 0, 'crash', 0, 1, 0.7); b.at(8, 0, 'crash', 0, 1, 1);
      b.at(7, 0, 'riser', 0, 16, 0.8);
      b.drum(15, { snare: '........x.x.xxXX' });
      b.line(0, 'lead', 'a4 . a4 c5 . a4 e5 . | d5 . c5 . b4 . a4 . | c5 . c5 f5 . c5 a5 . | g5 . f5 . e5 . d5 . | a4 . a4 c5 . a4 e5 . | d5 . c5 . b4 . c5 . | a4 - - - c5 - - - | b4 - - - g#4 - - -', 2, 0.9);
      b.line(8, 'lead', 'c6 - - - a5 - f5 - | d6 - - - b5 - g5 - | a5 - - - e5 - - - | . . a5 b5 c6 - b5 a5 | c6 - - - d6 - c6 - | b5 - - - g5 - d5 - | e5 - g#5 - b5 - d6 - | e6 - - - - - . .', 2, 1);
    },
  },

  // THE MUSIC LEVEL SONG: exactly 120 BPM, 72 bars, no loop. Do not change bar layout.
  groove: {
    bpm: 120, bars: 72, loop: false, key: 'G', mode: 'major', root: 7,
    sections: [['intro', 0, 8], ['verseA', 8, 16], ['chorusB', 24, 16], ['breakdown', 40, 8], ['final', 48, 16], ['outro', 64, 8]],
    compose(b) {
      const CH = { G: chord('g3 b3 d4 e4'), C: chord('g3 c4 d4 e4'), Am7: chord('g3 a3 c4 e4'), D: chord('f#3 a3 d4'), Bm7: chord('f#3 a3 b3 d4'),
        Em7: chord('e3 g3 b3 d4'), Cmaj7: chord('g3 b3 c4 e4'), Gt: chord('g3 b3 d4 g4') };
      const R = { G: 43, C: 36, Am7: 45, D: 38, Bm7: 47, Em7: 40, Cmaj7: 36, Gt: 43 };
      const V = ['G', 'C', 'Am7', 'D'], CHO = ['C', 'D', 'Bm7', 'Em7', 'C', 'D', 'G', 'G'], BRK = ['Em7', 'Cmaj7', 'G', 'D'];
      const prog = [...V, ...V, ...V, ...V, ...V, ...V, ...CHO, ...CHO, ...BRK, ...BRK, ...CHO, ...CHO, 'C', 'D', 'Em7', 'C', 'Am7', 'D', 'G', 'Gt'];
      const FUNK = [[0, 0, 3], [3, 12, 1], [6, 0, 2], [8, 7, 1], [10, 0, 1], [11, 12, 1], [13, 7, 1], [14, 0, 2]];
      const funkBass = (bar, r, vel) => { for (const [st, iv, len] of FUNK) b.at(bar, st, 'bass', r + iv, len, (st === 0 ? 1 : 0.78) * vel); };
      const chops = (bar, ch, vel) => { for (const st of [2, 6, 10, 13]) b.at(bar, st, 'clav', ch.slice(-3).map((n) => n + 12), 1, vel); };
      prog.forEach((c, bar) => {
        const ch = CH[c], r = R[c], next = CH[prog[bar + 1]] || ch;
        if (bar < 8) {                                   // intro: sparse, builds
          b.drum(bar, { hat: '..x...x...x...x.' });
          b.at(bar, 0, 'clav', ch.slice(-3).map((n) => n + 12), 1, 0.7); b.at(bar, 10, 'clav', ch.slice(-3).map((n) => n + 12), 1, 0.5);
          if (bar < 2) b.drum(bar, { rim: 'X...x...x...x...' });
          if (bar >= 2) b.drum(bar, { shk: 'o.x.o.x.o.x.o.x.' });
          if (bar === 2 || bar === 3) b.drum(bar, { kick: 'X.......X.......', rim: '....x.......x...' }, 0.85);
          if (bar >= 4) {
            b.drum(bar, { kick: 'X...X...X...X...' }, 0.9);
            for (const [st, iv, len] of [[0, 0, 4], [6, 0, 2], [8, 7, 2], [14, 0, 2]]) b.at(bar, st, 'bass', r + iv, len, 0.85);
            b.at(bar, 0, 'pad', ch, 16, 0.4);
          }
          if (bar >= 6) b.drum(bar, { clap: '....x.......x...' });
          if (bar === 7) { b.drum(bar, { snare: '....x.x.xxxxXXXX' }, 0.8); b.at(bar, 0, 'riser', 0, 16, 0.9); }
        } else if (bar < 24) {                           // verseA: four-on-the-floor groove
          b.drum(bar, { kick: 'X...X...X...X...', clap: '....X.......X...', snare: '....x.......x...', hat: 'xoxoxoxoxoxoxoxo' });
          if (bar % 2) b.drum(bar, { ohat: '..............x.' });
          funkBass(bar, r, 1);
          chops(bar, ch, 0.5);
          if (bar >= 16) { b.at(bar, 0, 'pad', ch, 16, 0.35); b.drum(bar, { conga: '......x.....x...', congaL: '..x.......x.....' }); }
        } else if (bar < 40 || (bar >= 48 && bar < 64)) { // chorusB / final: fullest
          const fin = bar >= 48;
          b.drum(bar, { kick: 'X...X...X...X...', clap: '....X.......X...', snare: '....x.......x...', hat: 'xoxoxoxoxoxoxoxo', ohat: '..x...x...x...x.' }, fin ? 1 : 0.95);
          if (fin) b.drum(bar, { conga: '......x.....x.x.', congaL: '..x.......x.....', shk: 'o.o.o.o.o.o.o.o.' });
          funkBass(bar, r, fin ? 1.05 : 1);
          chops(bar, ch, 0.35);
          b.at(bar, 0, 'pad', ch, 16, fin ? 0.6 : 0.5);
          b.at(bar, 0, 'brass', ch.map((n) => n + 12), 2, 1);
          if (fin) { b.at(bar, 6, 'brass', ch.map((n) => n + 12), 1, 0.8); b.at(bar, 10, 'brass', ch.map((n) => n + 12), 2, 0.85); }
          if (bar % 2) b.at(bar, 14, 'brass', next.map((n) => n + 12), 2, 0.9);
          if (bar % 8 === 0) b.at(bar, 0, 'crash', 0, 1, 0.8);
        } else if (bar < 48) {                           // breakdown: no kick, floaty, half-time
          b.at(bar, 0, 'pad', ch, 16, 0.9);
          b.at(bar, 0, 'sbass', r, 16, 0.7);
          b.drum(bar, { shk: 'x.o.x.o.x.o.x.o.', rim: '........X.......' });
          b.at(bar, 8, 'clap', 0, 1, 0.45);
          arp(b, bar, 'kal', ch.map((n) => n + 12), 0.4);
          if (bar === 46) { b.drum(bar, { snare: '........x...x...' }, 0.6); b.at(bar, 0, 'riser', 0, 32, 0.9); }
          if (bar === 47) b.drum(bar, { snare: 'x.x.x.x.xxxxXXXX' }, 0.75);
        } else if (bar < 70) {                           // outro groove
          b.drum(bar, { kick: 'X...X...X...X...', clap: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo', ohat: '..x...x...x...x.' });
          funkBass(bar, r, 1);
          b.at(bar, 0, 'pad', ch, 16, 0.6);
          b.at(bar, 0, 'brass', ch.map((n) => n + 12), 4, 1);
          if (bar === 64) b.at(bar, 0, 'crash', 0, 1, 0.8);
        } else if (bar === 70) {                         // big resolution on G, tom fill
          b.drum(bar, { kick: 'X.......X.......', clap: '....X.......X...' });
          b.at(bar, 0, 'brass', ch.map((n) => n + 12), 12, 1);
          b.at(bar, 0, 'pad', ch, 14, 0.7);
          b.at(bar, 0, 'bass', r, 8, 1); b.at(bar, 8, 'bass', r + 12, 4, 0.9);
          b.at(bar, 12, 'tom', 55, 1, 0.9); b.at(bar, 13, 'tom', 52, 1, 0.9); b.at(bar, 14, 'tom', 47, 1, 1); b.at(bar, 15, 'tom', 43, 1, 1);
          b.at(bar, 0, 'crash', 0, 1, 0.7);
        } else {                                         // bar 71: final hit, then silence
          b.at(bar, 0, 'kick', 0, 1, 1.15); b.at(bar, 0, 'crash', 0, 1, 1.2); b.at(bar, 0, 'timp', 31, 1, 1);
          b.at(bar, 0, 'brass', ch.map((n) => n + 12), 6, 1.15);
          b.at(bar, 0, 'pad', ch, 6, 0.9);
          b.at(bar, 0, 'bass', 31, 5, 1.1);
          for (const m of [79, 83, 86, 91]) b.at(bar, 0, 'bell', m, 4, 0.7);
        }
      });
      // melodies
      b.line(4, 'bell', 'd5 . . . g5 . . . | e5 . . . g5 . . . | c5 . . . e5 . . . | f#5 . . . a5 . . .', 2, 0.5);
      const VERSE1 = 'd5 . d5 b4 d5 . e5 . | g5 . e5 . d5 . b4 . | c5 . c5 a4 c5 . e5 . | f#5 - e5 - d5 - . . | d5 . d5 b4 d5 . g5 . | a5 . g5 . e5 . g5 . | e5 . d5 . c5 . a4 . | d5 - - - . . . .';
      const VERSE2 = 'b4 . d5 . g5 - e5 - | . . g5 . e5 d5 c5 . | a4 . c5 . e5 - d5 - | . . f#5 . a5 . f#5 . | b4 . d5 . g5 - e5 - | . . g5 . a5 b5 g5 . | e5 . d5 . c5 . a4 . | d5 - - - e5 - f#5 -';
      const HOOK = 'g5 . e5 g5 . a5 . g5 | . e5 d5 . e5 - - . | g5 . e5 g5 . b5 . a5 | . g5 e5 . d5 - - . | g5 . e5 g5 . a5 . g5 | . e5 d5 . e5 . g5 . | a5 . g5 . e5 . d5 . | g5 - - - . . . .';
      b.line(8, 'mal', VERSE1, 2, 1); b.line(16, 'flute', VERSE2, 2, 1); b.line(16, 'mal', VERSE2, 2, 0.45, -12);
      b.line(24, 'lead', HOOK, 2, 1); b.line(32, 'lead', HOOK, 2, 1); b.line(32, 'bell', HOOK, 2, 0.4, 12);
      b.line(40, 'bell', 'g5 . e5 g5 | b5 - a5 . | g5 - d5 . | f#5 - - - | g5 . e5 g5 | b5 - d6 . | b5 - g5 . | a5 - - - ', 4, 0.8);
      for (const bar of [48, 56]) { b.line(bar, 'lead', HOOK, 2, 1.05); b.line(bar, 'bell', HOOK, 2, 0.45, 12); b.line(bar, 'mal', HOOK, 2, 0.5, -12); }
      b.line(64, 'lead', 'e5 - - - g5 - c6 - | a5 - - - f#5 - d5 - | g5 - - - b5 - e6 - | d6 - - - c6 - g5 - | c6 - - - a5 - e5 - | f#5 - - - a5 - c6 - | b5 - - - - - d6 -', 2, 1);
      b.line(64, 'bell', 'e5 - - - g5 - c6 - | a5 - - - f#5 - d5 - | g5 - - - b5 - e6 - | d6 - - - c6 - g5 - | c6 - - - a5 - e5 - | f#5 - - - a5 - c6 - | b5 - - - - - d6 -', 2, 0.35, 12);
      b.at(71, 0, 'lead', 91, 6, 1);
    },
  },

  boss: {
    bpm: 140, bars: 16, loop: true, key: 'C', mode: 'minor', root: 0,
    sections: [['A', 0, 8], ['B', 8, 8]],
    compose(b) {
      const CH = { Cm: chord('c4 eb4 g4'), Ab: chord('c4 eb4 ab4'), Bb: chord('d4 f4 bb4'), G: chord('b3 d4 g4'), Fm: chord('c4 f4 ab4') };
      const R = { Cm: 36, Ab: 32, Bb: 34, G: 31, Fm: 41 };
      const prog = ['Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'G', 'Fm', 'Cm', 'Ab', 'G', 'Fm', 'Ab', 'G', 'G'];
      prog.forEach((c, bar) => {
        const r = R[c], ch = CH[c];
        [[0, 0], [2, 0], [4, 12], [6, 0], [8, 0], [10, 12], [12, 0], [14, 7]].forEach(([st, iv]) => b.at(bar, st, 'dbass', r + iv, 2, iv ? 0.75 : 1));
        for (let st = 0; st < 16; st++) b.at(bar, st, 'str', ch[[0, 1, 2, 1][st % 4]], 1, st % 4 === 0 ? 0.9 : 0.55);
        b.at(bar, 0, 'dpad', ch.map((n) => n - 12), 16, 0.8);
        b.drum(bar, { kick: 'X..x..X...X..x..', snare: '....X.......X...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' });
        b.at(bar, 0, 'timp', r + 12, 1, 1); b.at(bar, 6, 'timp', r + 12, 1, 0.7);
        if (bar % 2 === 0) b.at(bar, 0, 'brass', ch.map((n) => n - 12), 3, 0.8);
      });
      b.at(0, 0, 'crash', 0, 1, 0.8); b.at(8, 0, 'crash', 0, 1, 0.9);
      for (const bar of [7, 15]) { b.at(bar, 12, 'tom', 50, 1, 0.9); b.at(bar, 13, 'tom', 47, 1, 0.9); b.at(bar, 14, 'tom', 43, 1, 1); b.at(bar, 15, 'tom', 40, 1, 1); }
      b.line(0, 'blead', 'c5 - - - eb5 - d5 - | c5 - g4 - - - . . | ab4 - - - c5 - eb5 - | d5 - - - bb4 - - - | c5 - - - eb5 - g5 - | f5 - eb5 - d5 - c5 - | eb5 - - - c5 - ab4 - | b4 - - - - - . .', 2, 1);
      b.line(8, 'blead', 'f5 - - - ab5 - g5 - | eb5 - - - c5 - - - | ab5 - - - g5 - f5 - | g5 - - - d5 - b4 - | c6 - - - ab5 - f5 - | eb5 - - - f5 - ab5 - | g5 - - - - - - - | f5 - eb5 - d5 - b4 -', 2, 1);
    },
  },
};

const SONGS = {};
function getSong(id) {
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(SONG_DEFS, id)) return null;
  if (!SONGS[id]) {
    const d = SONG_DEFS[id], b = builder(d.bars);
    d.compose(b);
    const iv = d.mode === 'minor' ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    SONGS[id] = {
      id, bpm: d.bpm, bars: d.bars, loop: d.loop, key: d.key, mode: d.mode, root: d.root,
      scale: iv.map((i) => 60 + d.root + i),
      sections: d.sections.map(([name, startBar, bars]) => ({ name, startBar, bars })),
      steps: b.steps, total: d.bars * 16,
    };
  }
  return SONGS[id];
}

// ---------------------------------------------------------------------------------------------
// music engine (lookahead scheduler on the AudioContext clock)
function tick() {
  if (!ctx || !M) return;
  const c = M, now = ctx.currentTime, horizon = now + LOOKAHEAD;
  while (c.step < c.end) {
    const t = c.t0 + c.step * c.sp16;
    if (t >= horizon) break;
    if (t >= now - 0.03) playStep(c, c.step, t);     // drop notes we are already too late for
    c.step++;
  }
}
function playStep(c, step, t) {
  const s = c.song, evs = s.steps[s.loop ? step % s.total : step];
  for (const e of evs) {
    try { INS[e[0]](c.dest, t, e[1], e[2] * c.sp16, e[3]); } catch (err) { warn(err); }
  }
}
function startSong(id, fromBeat, fadeIn) {
  const song = getSong(id);
  if (!song) return;
  const spb = 60 / song.bpm, totalBeats = song.bars * 4;
  let fb = Math.max(0, num(fromBeat, 0));
  if (song.loop) fb %= totalBeats;
  const fade = Math.max(0, num(fadeIn, 0.3));
  if (M) fadeSong(M, M.id === id ? 0.08 : Math.max(0.15, fade));
  const now = ctx.currentTime, start = now + 0.04;
  const dry = ctx.createGain(), wet = ctx.createGain();
  for (const g of [dry, wet]) {
    g.gain.value = MUSIC_TRIM;
    if (fade > 0) { g.gain.setValueAtTime(0.0001, now); g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(MUSIC_TRIM, start + fade); }
  }
  dry.connect(B.mus.dry); wet.connect(B.mus.wet);
  const c = {
    id, song, spb, sp16: spb / 4, t0: start - fb * spb, fromBeat: fb,
    step: Math.ceil(fb * 4 - 1e-6), end: song.loop ? Infinity : song.total, dry, wet, dest: { dry, wet },
  };
  // pads that started earlier in the current bar keep sounding when starting mid-bar
  const s0 = c.step, barStart = s0 - (s0 % 16);
  for (let i = barStart; i < s0; i++) {
    for (const e of song.steps[song.loop ? i % song.total : i] || []) {
      if ((e[0] === 'pad' || e[0] === 'dpad') && i + e[2] > s0) {
        try { INS[e[0]](c.dest, start, e[1], (i + e[2] - s0) * c.sp16, e[3]); } catch (err) { warn(err); }
      }
    }
  }
  M = c;
  tick();
}
function fadeSong(c, fade) {
  const now = ctx.currentTime;
  for (const g of [c.dry, c.wet]) {
    const p = g.gain; p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(0, now + Math.max(0.01, fade));
  }
  c.end = c.step;                                     // stop scheduling this instance
  setTimeout(() => { try { c.dry.disconnect(); c.wet.disconnect(); } catch (_) { /* ok */ } }, (fade + 3) * 1000);
}
function setBus(params, value) {
  const now = ctx.currentTime;
  for (const p of params) { p.cancelScheduledValues(now); p.setTargetAtTime(value, now, 0.02); }
}
function duckMusic(amount, seconds) {
  if (!ctx || !B) return;
  const now = ctx.currentTime;
  let level = Math.max(0.0001, 1 - clamp(num(amount, 0.5), 0, 1));
  let until = now + 0.05 + Math.max(0, num(seconds, 0.4));
  if (now < duckState.until) { level = Math.min(level, duckState.level); until = Math.max(until, duckState.until); }
  duckState = { level, until };
  for (const g of B.duck) {
    const p = g.gain; p.cancelScheduledValues(now); p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(level, now + 0.05); p.setValueAtTime(level, until); p.linearRampToValueAtTime(1, until + 0.35);
  }
}

// ---------------------------------------------------------------------------------------------
// recorded music: one MP3 per song id in assets/music (all CC0, listed in LICENSES.txt there).
// A track is downloaded and decoded the first time it is asked for, then looped on the same music
// bus as the synth songs, so the music volume, mute and ducking all apply. Tracks crossfade into
// each other. While a file is still loading, or if it cannot be loaded, the synth song named in
// `synth` plays instead. Add ?synthmusic to the page address to turn the recordings off.
const TRACKS = {
  title: { file: 'title.mp3', synth: 'title', next: ['forest'] },      // menus
  forest: { file: 'forest.mp3', synth: 'forest', next: ['tense'] },    // world 1
  canopy: { file: 'canopy.mp3', synth: 'forest', next: ['tense'] },    // world 2
  tense: { file: 'tense.mp3', synth: 'boss' },                         // hard stretches
  chase: { file: 'chase.mp3', synth: 'chase', next: ['boss'] },        // world 3
  boss: { file: 'boss.mp3', synth: 'boss' },                           // world 3, second half
  coast: { file: 'coast.mp3', synth: 'title' },                        // world 4
  crypt: { file: 'crypt.mp3', synth: 'boss', next: ['boss'] },         // world 5 (its boss fight switches to 'boss')
  results: { file: 'results.mp3', synth: null, once: true },           // short fanfare, played once
};
const FILE_TRIM = 1.4;        // recording level into the music bus (the files are levelled to about -16 LUFS)
const XFADE = 0.5;            // seconds: crossfade between tracks
const KEEP_DECODED = 3;       // decoded tracks kept in memory (roughly 35 MB each); the rest are decoded again when needed
const NO_FILES = typeof location !== 'undefined' && /[?&]synthmusic\b/.test((location && location.search) || '');
let TRACK_BASE = 'assets/music/';
try { TRACK_BASE = new URL('../../assets/music/', import.meta.url).href; } catch (_) { /* keep the relative path */ }
const TR = {};                // id -> { bytes, buf, fetching, promise, failedAt, loopStart, loopEnd, used }
let F = null;                 // playing recording: { id, src, g, t0 }
let wantId = null;            // the song the game asked for last
let reqSeq = 0, useClock = 0;

const isTrack = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(TRACKS, id);
const hasTrack = (id) => !NO_FILES && isTrack(id) && typeof fetch === 'function';
const trackRec = (id) => TR[id] || (TR[id] = { bytes: null, buf: null, fetching: null, promise: null, failedAt: -1e9, loopStart: 0, loopEnd: 0, used: 0 });
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function fetchTrack(id) {                              // download only: needs no AudioContext
  const r = trackRec(id);
  if (r.bytes) return Promise.resolve(r.bytes);
  if (r.fetching) return r.fetching;
  if (nowMs() - r.failedAt < 15000) return Promise.reject(new Error('music file failed a moment ago: ' + id));
  r.fetching = fetch(TRACK_BASE + TRACKS[id].file)
    .then((res) => { if (!res.ok) throw new Error('music file ' + TRACKS[id].file + ': HTTP ' + res.status); return res.arrayBuffer(); })
    .then((ab) => { r.bytes = ab; r.fetching = null; return ab; }, (e) => { r.fetching = null; r.failedAt = nowMs(); throw e; });
  return r.fetching;
}
function decodeBytes(ab) {
  return new Promise((res, rej) => {
    try { const p = ctx.decodeAudioData(ab, res, rej); if (p && typeof p.then === 'function') p.then(res, rej); } catch (e) { rej(e); }
  });
}
function loadTrack(id) {                               // download + decode
  const r = trackRec(id);
  if (r.buf) return Promise.resolve(r);
  if (r.promise) return r.promise;
  if (nowMs() - r.failedAt < 15000) return Promise.reject(new Error('music file failed a moment ago: ' + id));
  r.promise = fetchTrack(id).then((ab) => decodeBytes(ab.slice(0))).then((buf) => {
    r.promise = null; r.buf = buf;
    // an MP3 carries a few milliseconds of silence at both ends: loop inside them, so there is no gap
    const d = buf.getChannelData(0), n = d.length, sr = buf.sampleRate, lim = Math.min(n >> 1, Math.floor(sr * 0.2));
    let a = 0, z = n;
    while (a < lim && Math.abs(d[a]) < 0.002) a++;
    while (z > n - lim && Math.abs(d[z - 1]) < 0.002) z--;
    r.loopStart = a < lim ? a / sr : 0; r.loopEnd = z > n - lim ? z / sr : n / sr;
    return r;
  }, (e) => { r.promise = null; r.failedAt = nowMs(); throw e; });
  return r.promise;
}
function dropOldTracks() {
  const live = Object.keys(TR).filter((id) => TR[id].buf).sort((a, b) => TR[a].used - TR[b].used);
  let extra = live.length - KEEP_DECODED;
  for (const id of live) {
    if (extra <= 0) break;
    if ((F && F.id === id) || id === wantId) continue;
    TR[id].buf = null; extra--;                        // the downloaded bytes stay, so it can be decoded again
  }
}
function fadeTrack(f, fade) {
  const now = ctx.currentTime, p = f.g.gain, d = Math.max(0.01, fade);
  try { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(0, now + d); f.src.stop(now + d + 0.05); } catch (_) { /* ok */ }
  if (F === f) F = null;
}
function playTrack(id, fadeIn) {
  const r = trackRec(id), def = TRACKS[id], now = ctx.currentTime;
  const fade = (M || F) ? Math.max(XFADE, num(fadeIn, 0)) : Math.max(0.02, num(fadeIn, 0.3));
  if (M) { fadeSong(M, fade); M = null; }
  if (F) fadeTrack(F, fade);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = r.buf;
  if (!def.once) { src.loop = true; src.loopStart = r.loopStart; src.loopEnd = r.loopEnd; }
  g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(FILE_TRIM, now + fade);
  src.connect(g); g.connect(B.mus.dry);
  const f = { id, src, g, t0: now };
  src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (_) { /* ok */ } if (F === f) F = null; };
  src.start(now, r.loopStart);
  F = f; r.used = ++useClock;
  dropOldTracks();
  for (const nx of def.next || []) if (hasTrack(nx)) fetchTrack(nx).catch(() => {});   // warm up what usually comes next
}
function synthFallback(id, fadeIn) {
  const sid = TRACKS[id] && TRACKS[id].synth;
  if (F) fadeTrack(F, XFADE);
  if (!sid || !getSong(sid)) { if (M) { fadeSong(M, XFADE); M = null; } return; }
  if (M && M.id === sid) return;
  startSong(sid, 0, Math.max(XFADE, num(fadeIn, 0.3)));
}
// the one way in for playMusic(): picks the recording, or the synth song when there is none
function requestMusic(id, fromBeat, fadeIn) {
  const seq = ++reqSeq;
  pendingMusic = null;
  if (!hasTrack(id)) {
    const sid = getSong(id) ? id : (isTrack(id) ? TRACKS[id].synth : null);
    if (!sid || !getSong(sid)) return;
    wantId = id;
    if (F) fadeTrack(F, Math.max(0.15, num(fadeIn, 0.3)));
    if (sid === id || !(M && M.id === sid)) startSong(sid, fromBeat, fadeIn);
    return;
  }
  wantId = id;
  if (F && F.id === id) { if (M) { fadeSong(M, XFADE); M = null; } return; }      // already playing: carry on
  if (trackRec(id).buf) { playTrack(id, fadeIn); return; }
  const mine = () => seq === reqSeq && wantId === id && ctx && B;
  let settled = false;
  loadTrack(id).then(() => { settled = true; if (mine()) playTrack(id, fadeIn); },
    (e) => { settled = true; warn(e); if (mine()) synthFallback(id, fadeIn); });
  // give the file a moment before falling back: longer when other music is still playing meanwhile.
  // If it is already downloaded and only being decoded it is a moment away, so no stand-in then.
  setTimeout(() => { if (!settled && mine() && !trackRec(id).bytes) synthFallback(id, fadeIn); }, (M || F) ? 2500 : 1500);
}

// ---------------------------------------------------------------------------------------------
// key helpers for melodic sfx (follow the playing song's key)
function keyInfo() {
  const s = M && M.song;
  return { root: s ? s.root : 0, minor: !!(s && s.mode === 'minor') };
}
const kroot = (lo) => lo + ((keyInfo().root - lo) % 12 + 12) % 12;   // song root as a midi note in [lo, lo+11]
function glimmerNote(step) {
  const k = keyInfo(), iv = k.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  const i = clamp(Math.floor(Math.max(0, num(step, 0))), 0, 10);   // 5 notes per octave, capped at 2 octaves
  return kroot(69) + iv[i % 5] + 12 * Math.floor(i / 5);
}

// ---------------------------------------------------------------------------------------------
// sound effects: fn(voice, time, pitchRatio, opts, semitones). META = [base volume, reverb send]
const META = {
  jump: [0.55, 0.08], land: [0.62, 0.02], step: [0.2, 0], skid: [1.0, 0.05], walljump: [0.55, 0.1], glide_open: [0.8, 0.12],
  punch: [0.8, 0.05], hit: [0.58, 0.08], stomp: [0.6, 0.08], pop: [0.5, 0.2], glimmer: [0.45, 0.3], glimmer_big: [0.5, 0.35],
  jar_break: [0.5, 0.15], free: [0.55, 0.25], bounce: [0.5, 0.12], checkpoint: [0.55, 0.35], heart: [0.55, 0.25], hurt: [0.5, 0.08],
  death: [0.4, 0.15], respawn: [0.5, 0.35], crumble: [0.55, 0.12], roar: [0.75, 0.2], crash: [0.75, 0.15], whoosh: [0.7, 0.08],
  slash: [0.8, 0.06], shoot: [0.6, 0.06], bones: [0.5, 0.12], boom: [0.42, 0.22], weapon: [0.5, 0.3],
  cast: [0.5, 0.3], zap: [0.5, 0.18],
  bird: [0.2, 0.45], splash: [0.5, 0.15], ui_move: [0.3, 0.02], ui_select: [0.45, 0.15], ui_back: [0.4, 0.08], pause: [0.45, 0.12], win: [0.6, 0.2], medal: [0.5, 0.35],
};
const SFX = {
  // a Bone Mage casts: an eerie rising whine with a soft crackle, then the bolt leaves
  cast(v, t, p) {
    tone(v, 'sawtooth', 180 * p, t, { to: 520 * p, glide: 0.3, peak: 0.28, a: 0.02, d: 0.32, lp: 1800 });
    tone(v, 'sine', 360 * p, t, { to: 1040 * p, glide: 0.3, peak: 0.3, a: 0.02, d: 0.34 });
    hiss(v, 'white', t, { type: 'bandpass', f: 2400, to: 5200, glide: 0.3, Q: 2.5, peak: 0.22, a: 0.02, d: 0.3 });
    fm(v, 660 * p, t + 0.3, { ratio: 1.41, index: 2.4, idxDecay: 0.2, peak: 0.34, d: 0.45 });
  },
  // a magic bolt bursts (on a wall, on a blade, on the player)
  zap(v, t, p) {
    tone(v, 'square', 1500 * p, t, { to: 240 * p, glide: 0.09, peak: 0.3, a: 0.001, d: 0.1, lp: 4200 });
    hiss(v, 'white', t, { type: 'highpass', f: 2600, peak: 0.45, a: 0.001, d: 0.07 });
    fm(v, 420 * p, t + 0.01, { ratio: 2.4, index: 1.6, idxDecay: 0.12, peak: 0.26, d: 0.28 });
  },
  // blade swing: a fast airy sweep with a thin metal ring
  slash(v, t, p) {
    const { f } = hiss(v, 'white', t, { f: 900 * p, Q: 2.4, peak: 1, a: 0.008, d: 0.13 });
    f.frequency.setValueAtTime(900 * p, t); f.frequency.exponentialRampToValueAtTime(5200 * p, t + 0.07); f.frequency.exponentialRampToValueAtTime(1800 * p, t + 0.15);
    fm(v, 1900 * p, t + 0.02, { ratio: 2.76, index: 1.4, idxDecay: 0.08, peak: 0.16, d: 0.22 });
    tone(v, 'sine', 420 * p, t, { to: 180 * p, glide: 0.09, peak: 0.18, a: 0.004, d: 0.08 });
  },
  // crossbow: a string twang, a wooden click and the bolt hissing away
  shoot(v, t, p) {
    tone(v, 'triangle', 620 * p, t, { to: 210 * p, glide: 0.07, peak: 0.8, a: 0.001, d: 0.12 });
    tone(v, 'square', 1240 * p, t, { to: 400 * p, glide: 0.05, peak: 0.16, a: 0.001, d: 0.05, lp: 3000 });
    hiss(v, 'white', t, { type: 'highpass', f: 3000, peak: 0.4, a: 0.001, d: 0.03 });
    hiss(v, 'pink', t + 0.02, { f: 1800 * p, to: 700 * p, glide: 0.16, Q: 1.5, peak: 0.35, a: 0.01, d: 0.16 });
  },
  // skeleton: a dry rattle of small hollow knocks
  bones(v, t, p) {
    for (let k = 0; k < 6; k++) {
      const tt = t + k * 0.028 + rnd(0, 0.014), f = rnd(700, 1900) * p * (1 - k * 0.06);
      tone(v, 'triangle', f, tt, { to: f * 0.7, glide: 0.03, peak: rnd(0.35, 0.7), a: 0.001, d: 0.035 });
      hiss(v, 'white', tt, { f: f * 2.2, Q: 6, peak: 0.25, a: 0.001, d: 0.02 });
    }
    tone(v, 'sine', 190 * p, t, { to: 110 * p, glide: 0.06, peak: 0.3, a: 0.002, d: 0.08 });
  },
  // a kill: a soft thump, a burst of air and a bright spray of bell notes in the song's key
  boom(v, t, p) {
    tone(v, 'sine', 170 * p, t, { to: 48 * p, glide: 0.2, peak: 1, a: 0.002, d: 0.3 });
    hiss(v, 'white', t, { type: 'lowpass', f: 5200, to: 700, glide: 0.25, Q: 0.7, peak: 0.7, a: 0.002, d: 0.28 });
    hiss(v, 'white', t, { type: 'highpass', f: 5000, peak: 0.3, a: 0.001, d: 0.09 });
    const r = kroot(72), iv = keyInfo().minor ? [0, 3, 7, 12, 15, 19] : [0, 4, 7, 12, 16, 19];
    iv.forEach((i, k) => fm(v, mtof(r + i) * p, t + 0.03 + k * 0.035, { ratio: 3.5, index: 1.0, idxDecay: 0.25, peak: 0.2, d: 0.5 }));
    for (let k = 0; k < 5; k++) { const f = rnd(1800, 4200) * p; tone(v, 'sine', f, t + 0.08 + rnd(0, 0.25), { to: f * 1.5, glide: 0.04, peak: rnd(0.06, 0.14), a: 0.001, d: 0.05 }); }
  },
  // weapon pickup: a metal shing, then a rising three-note flourish
  weapon(v, t, p) {
    fm(v, 1320 * p, t, { ratio: 2.76, index: 2.2, idxDecay: 0.18, peak: 0.3, d: 0.6 });
    hiss(v, 'white', t, { type: 'highpass', f: 5200, peak: 0.25, a: 0.004, d: 0.2 });
    const r = kroot(72);
    [0, 7, 12].forEach((iv, i) => fm(v, mtof(r + iv) * p, t + 0.07 + i * 0.07, { ratio: 2, index: 0.8, idxDecay: 0.3, peak: 0.32, d: 0.5 }));
    tone(v, 'triangle', mtof(r - 12) * p, t + 0.07, { peak: 0.25, a: 0.005, d: 0.3 });
  },
  // a little bird call: 2-5 quick whistled notes that slide up or down
  bird(v, t, p) {
    const n = 2 + Math.floor(Math.random() * 4), base = (2300 + Math.random() * 1500) * p, up = Math.random() > 0.4;
    for (let i = 0; i < n; i++) {
      const f = base * (1 + (Math.random() - 0.5) * 0.25), tt = t + i * (0.085 + Math.random() * 0.05);
      tone(v, 'sine', f, tt, { to: f * (up ? 1.28 : 0.78), glide: 0.055, peak: 0.3 + Math.random() * 0.2, a: 0.006, d: 0.06 + Math.random() * 0.05 });
    }
  },
  jump(v, t, p) {
    const o = tone(v, 'triangle', 230 * p, t, { to: 700 * p, glide: 0.12, peak: 0.7, a: 0.006, d: 0.2 });
    wobble(v, o, t, 0.25, 26, 30 * p);
    tone(v, 'sine', 460 * p, t, { to: 1400 * p, glide: 0.1, peak: 0.2, a: 0.004, d: 0.12 });
    hiss(v, 'pink', t, { f: 900, to: 3000, glide: 0.1, peak: 0.12, a: 0.02, d: 0.08 });
  },
  land(v, t, p) {
    tone(v, 'sine', 140 * p, t, { to: 45 * p, glide: 0.1, peak: 1, a: 0.003, d: 0.14 });
    hiss(v, 'brown', t, { type: 'lowpass', f: 600 * p, Q: 0.7, peak: 0.8, a: 0.003, d: 0.08 });
  },
  step(v, t, p) {
    const r = p * rnd(0.85, 1.2);
    hiss(v, 'white', t, { f: 2300 * r, Q: 1.4, peak: 0.6, a: 0.001, d: 0.025 });
    tone(v, 'sine', 210 * r, t, { to: 120 * r, glide: 0.035, peak: 0.5, a: 0.002, d: 0.035 });
  },
  skid(v, t, p) {
    hiss(v, 'pink', t, { f: 2200 * p, to: 800 * p, glide: 0.2, Q: 1.6, peak: 0.9, a: 0.01, d: 0.2, am: { rate: 42, depth: 0.45, type: 'sawtooth' } });
    hiss(v, 'white', t, { type: 'highpass', f: 4000, peak: 0.15, a: 0.005, d: 0.12 });
  },
  walljump(v, t, p) {
    tone(v, 'square', 400 * p, t, { to: 1150 * p, glide: 0.09, peak: 0.28, a: 0.003, d: 0.12, lp: 3200 });
    tone(v, 'sine', 1600 * p, t + 0.035, { peak: 0.3, a: 0.002, d: 0.2 });
    tone(v, 'sine', 2400 * p, t + 0.06, { peak: 0.15, a: 0.002, d: 0.15 });
    hiss(v, 'white', t, { type: 'highpass', f: 2500, peak: 0.25, a: 0.004, d: 0.07 });
  },
  glide_open(v, t, p) {
    hiss(v, 'pink', t, { f: 450 * p, to: 2600 * p, glide: 0.24, Q: 1.3, peak: 0.9, a: 0.05, d: 0.3, am: { rate: 21, depth: 0.45, type: 'triangle' } });
    tone(v, 'sine', 300 * p, t + 0.03, { to: 560 * p, glide: 0.08, peak: 0.28, a: 0.005, d: 0.12 });
    tone(v, 'triangle', 700 * p, t + 0.12, { to: 900 * p, glide: 0.1, peak: 0.08, a: 0.01, d: 0.15 });
  },
  punch(v, t, p) {
    hiss(v, 'white', t, { f: 700 * p, to: 3400 * p, glide: 0.08, Q: 2.2, peak: 1, a: 0.015, d: 0.09 });
    tone(v, 'sine', 300 * p, t, { to: 150 * p, glide: 0.08, peak: 0.25, a: 0.01, d: 0.07 });
  },
  hit(v, t, p) {
    tone(v, 'sine', 240 * p, t, { to: 70 * p, glide: 0.09, peak: 1, a: 0.002, d: 0.16 });
    hiss(v, 'white', t, { type: 'highpass', f: 1300, Q: 0.7, peak: 0.75, a: 0.001, d: 0.05 });
    tone(v, 'square', 640 * p, t, { to: 300 * p, glide: 0.07, peak: 0.2, a: 0.001, d: 0.08, lp: 2400 });
  },
  stomp(v, t, p) {
    tone(v, 'triangle', 520 * p, t, { to: 140 * p, glide: 0.07, peak: 0.6, a: 0.003, d: 0.08 });
    const o = tone(v, 'sine', 170 * p, t + 0.06, { to: 640 * p, glide: 0.12, peak: 0.55, a: 0.008, d: 0.16 });
    wobble(v, o, t + 0.06, 0.2, 30, 45 * p);
    hiss(v, 'brown', t, { type: 'lowpass', f: 900, peak: 0.6, a: 0.002, d: 0.07 });
  },
  pop(v, t, p) {
    tone(v, 'sine', 380 * p, t, { to: 1300 * p, glide: 0.05, peak: 0.85, a: 0.002, d: 0.08 });
    hiss(v, 'white', t, { type: 'highpass', f: 3000, peak: 0.35, a: 0.001, d: 0.015 });
    for (let k = 0; k < 3; k++) {
      const tt = t + 0.04 + k * 0.035 + rnd(0, 0.01), f = rnd(700, 1100) * p;
      tone(v, 'sine', f, tt, { to: f * 2.2, glide: 0.03, peak: 0.3, a: 0.002, d: 0.045 });
    }
    const r = kroot(84);
    [0, 7, 12].forEach((iv, i) => fm(v, mtof(r + iv) * p, t + 0.08 + i * 0.05, { ratio: 3.5, index: 0.6, idxDecay: 0.2, peak: 0.16, d: 0.3 }));
  },
  glimmer(v, t, p, o) {
    const f = mtof(glimmerNote(o.step)) * p;
    fm(v, f, t, { ratio: 3, index: 1.2, idxDecay: 0.12, peak: 0.8, d: 0.55 });
    tone(v, 'sine', f * 2, t, { peak: 0.14, a: 0.002, d: 0.2 });
    tone(v, 'sine', f * 4.02, t, { peak: 0.05, a: 0.001, d: 0.06 });
  },
  glimmer_big(v, t, p) {
    const r = kroot(67);
    [0, 4, 7, 12, 16, 19, 24].forEach((iv, i) => fm(v, mtof(r + iv) * p, t + i * 0.03, { ratio: 3.5, index: 1.2, idxDecay: 0.5, peak: 0.26, d: 1.0 }));
    for (let i = 0; i < 6; i++) tone(v, 'sine', mtof(r + 24 + [0, 2, 4, 7, 9][i % 5]) * p, t + 0.15 + i * 0.07 + rnd(0, 0.03), { peak: 0.1, a: 0.002, d: 0.15 });
    hiss(v, 'white', t, { type: 'highpass', f: 6000, peak: 0.12, a: 0.08, d: 0.6 });
  },
  jar_break(v, t, p) {
    hiss(v, 'white', t, { type: 'highpass', f: 2500, peak: 0.9, a: 0.001, d: 0.035 });
    tone(v, 'triangle', 860 * p, t, { to: 560 * p, glide: 0.05, peak: 0.35, a: 0.001, d: 0.07 });
    hiss(v, 'white', t + 0.01, { f: 4200 * p, Q: 0.9, peak: 0.45, a: 0.002, d: 0.2 });
    for (let k = 0; k < 7; k++) fm(v, rnd(2600, 6400) * p, t + 0.02 + rnd(0, 0.28), { ratio: 2.7, index: 0.4, idxDecay: 0.05, peak: rnd(0.08, 0.18), d: rnd(0.06, 0.22) });
  },
  free(v, t, p) {
    const r = kroot(60), tt = [0, 0.085, 0.17, 0.27];
    [7, 12, 16, 19].forEach((iv, i) => {
      const f = mtof(r + iv) * p, last = i === 3;
      fm(v, f, t + tt[i], { ratio: 4, index: 1, idxDecay: 0.06, peak: last ? 0.5 : 0.4, d: last ? 0.6 : 0.25 });
      tone(v, 'square', f, t + tt[i], { peak: last ? 0.09 : 0.07, a: 0.005, d: last ? 0.35 : 0.1, lp: 2500 });
    });
  },
  bounce(v, t, p) {
    const o = tone(v, 'triangle', 105 * p, t, { to: 470 * p, glide: 0.3, peak: 0.9, a: 0.005, d: 0.42, lp: 2000 });
    const l = osc(v, 'sine', 15, t, t + 0.45), lg = gain(v);
    lg.gain.setValueAtTime(45 * p, t); lg.gain.exponentialRampToValueAtTime(3, t + 0.4); l.connect(lg); lg.connect(o.frequency);
    tone(v, 'sine', 55 * p, t, { to: 230 * p, glide: 0.3, peak: 0.5, a: 0.005, d: 0.35 });
  },
  checkpoint(v, t, p) {
    const r = kroot(60) + 12, iv = [0, 2, 4, 7, 9];
    for (let i = 0; i <= 10; i++) fm(v, mtof(r + iv[i % 5] + 12 * Math.floor(i / 5)) * p, t + i * 0.055, { ratio: 3.5, index: 1, idxDecay: 0.4, peak: 0.12 + i * 0.012, d: 0.7 });
    [0, 4, 7].forEach((i) => tone(v, 'sine', mtof(r - 12 + i) * p, t, { peak: 0.1, a: 0.25, d: 0.9 }));
    hiss(v, 'white', t, { type: 'highpass', f: 6500, peak: 0.08, a: 0.4, d: 0.5 });
  },
  heart(v, t, p) {
    const r = kroot(72);
    [0, 7, 12].forEach((iv, i) => {
      const f = mtof(r + iv) * p, tt = t + i * 0.07, last = i === 2;
      tone(v, 'triangle', f, tt, { peak: 0.35, a: 0.004, d: last ? 0.35 : 0.1, lp: 3000 });
      fm(v, f * 2, tt, { ratio: 3.5, index: 0.5, idxDecay: 0.1, peak: 0.12, d: last ? 0.4 : 0.12 });
    });
    tone(v, 'sine', 300 * p, t, { to: 600 * p, glide: 0.05, peak: 0.25, a: 0.002, d: 0.06 });
  },
  hurt(v, t, p) {
    const o = tone(v, 'triangle', 780 * p, t, { to: 260 * p, glide: 0.22, peak: 0.6, a: 0.004, d: 0.26, lp: 2200 });
    wobble(v, o, t, 0.28, 18, 35 * p);
    tone(v, 'sine', 980 * p, t, { to: 620 * p, glide: 0.04, peak: 0.35, a: 0.001, d: 0.07 });
    tone(v, 'sine', 170, t, { to: 70, glide: 0.08, peak: 0.5, a: 0.002, d: 0.1 });
  },
  death(v, t, p) {
    const D = 0.95, o = osc(v, 'triangle', 640 * p, t, t + D + 0.05);
    o.frequency.exponentialRampToValueAtTime(85 * p, t + D);
    const l = osc(v, 'sine', 7, t, t + D + 0.05), lg = gain(v);
    l.frequency.linearRampToValueAtTime(12, t + D);
    lg.gain.setValueAtTime(10 * p, t); lg.gain.linearRampToValueAtTime(70 * p, t + D); l.connect(lg); lg.connect(o.frequency);
    const lp = filt(v, 'lowpass', 2200, 0.8), g = gain(v);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.6, t + 0.02); g.gain.setValueAtTime(0.6, t + D - 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + D);
    o.connect(lp); lp.connect(g); g.connect(v.out);
    hiss(v, 'pink', t, { f: 2400, to: 400, glide: D, peak: 0.15, a: 0.05, d: D - 0.05 });
    tone(v, 'sine', 320 * p, t + D - 0.05, { to: 950 * p, glide: 0.03, peak: 0.45, a: 0.002, d: 0.06 });
    hiss(v, 'white', t + D - 0.05, { type: 'highpass', f: 2500, peak: 0.3, a: 0.001, d: 0.02 });
  },
  respawn(v, t, p) {
    const r = kroot(72), sc = keyInfo().minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    for (let i = 0; i < 7; i++) tone(v, 'sine', mtof(r + sc[i % 5] + 12 * Math.floor(i / 5)) * p, t + i * 0.06, { peak: 0.22, a: 0.02, d: 0.45 });
    hiss(v, 'white', t, { f: 1500, to: 7500, glide: 0.55, Q: 1.2, peak: 0.12, a: 0.3, d: 0.35 });
    [0, 7].forEach((i) => tone(v, 'sine', mtof(r - 12 + i) * p, t, { peak: 0.1, a: 0.2, d: 0.6 }));
  },
  crumble(v, t, p) {
    hiss(v, 'white', t, { type: 'highpass', f: 1800, peak: 0.7, a: 0.001, d: 0.04 });
    hiss(v, 'brown', t, { type: 'lowpass', f: 320 * p, peak: 0.8, a: 0.02, d: 0.45 });
    grains(v, t + 0.02, 0.5, 10, 500 * p, 1800 * p, 0.6);
  },
  roar(v, t, p) {
    const D = 1.25;
    duckMusic(0.35, 0.9);
    const ws = ctx.createWaveShaper(); ws.curve = DRIVE; v.nodes.push(ws);
    const am = gain(v, 0.55), l = osc(v, 'sawtooth', 32, t, t + D), lg = gain(v, 0.45);
    l.frequency.linearRampToValueAtTime(24, t + D); l.connect(lg); lg.connect(am.gain);
    const lp = filt(v, 'lowpass', 900, 0.7), e = gain(v);
    lp.frequency.setValueAtTime(450, t); lp.frequency.exponentialRampToValueAtTime(2400, t + 0.25); lp.frequency.exponentialRampToValueAtTime(700, t + D);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(1, t + 0.14); e.gain.setValueAtTime(1, t + 0.7); e.gain.exponentialRampToValueAtTime(0.0001, t + D);
    const f0 = [58, 92, 74, 46];
    for (const [r, type, lv] of [[1, 'sawtooth', 0.5], [1.5, 'sawtooth', 0.32], [0.5, 'square', 0.4], [2.03, 'sawtooth', 0.18]]) {
      const o = osc(v, type, f0[0] * r * p, t, t + D), fr = o.frequency;
      fr.exponentialRampToValueAtTime(f0[1] * r * p, t + 0.25); fr.exponentialRampToValueAtTime(f0[2] * r * p, t + 0.8); fr.exponentialRampToValueAtTime(f0[3] * r * p, t + D);
      o.detune.value = rnd(-15, 15);
      const g = gain(v, lv); o.connect(g); g.connect(ws);
    }
    const n = noise(v, 'pink', t, t + D), nb = filt(v, 'bandpass', 900, 0.8), ng = gain(v, 0.9);
    n.connect(nb); nb.connect(ng); ng.connect(am);
    ws.connect(am);
    const f1 = filt(v, 'bandpass', 650, 1.4), f2 = filt(v, 'bandpass', 1150, 2), mix = gain(v, 1), dry = gain(v, 0.35);
    am.connect(f1); am.connect(f2); am.connect(dry); f1.connect(mix); f2.connect(mix); dry.connect(mix);
    mix.connect(lp); lp.connect(e); e.connect(v.out);
  },
  crash(v, t, p) {
    tone(v, 'sine', 100 * p, t, { to: 32 * p, glide: 0.5, peak: 1, a: 0.002, d: 0.6 });
    hiss(v, 'brown', t, { type: 'lowpass', f: 1500, peak: 0.9, a: 0.001, d: 0.4 });
    hiss(v, 'white', t, { type: 'highpass', f: 2500, peak: 0.5, a: 0.001, d: 0.05 });
    grains(v, t + 0.06, 0.4, 7, 700 * p, 2200 * p, 0.35);
  },
  whoosh(v, t, p) {
    const { f } = hiss(v, 'white', t, { f: 350 * p, Q: 1.8, peak: 0.9, a: 0.12, d: 0.22 });
    f.frequency.setValueAtTime(350 * p, t); f.frequency.exponentialRampToValueAtTime(2600 * p, t + 0.14); f.frequency.exponentialRampToValueAtTime(700 * p, t + 0.34);
  },
  splash(v, t, p) {
    tone(v, 'sine', 180 * p, t, { to: 650 * p, glide: 0.06, peak: 0.6, a: 0.002, d: 0.1 });
    hiss(v, 'white', t, { type: 'lowpass', f: 6000 * p, to: 900 * p, glide: 0.4, Q: 0.8, peak: 0.7, a: 0.006, d: 0.42 });
    hiss(v, 'white', t + 0.02, { type: 'highpass', f: 4000, peak: 0.18, a: 0.02, d: 0.5 });
    for (let k = 0; k < 6; k++) {
      const tt = t + 0.06 + rnd(0, 0.35), f = rnd(900, 2400) * p;
      tone(v, 'sine', f, tt, { to: f * 1.8, glide: 0.025, peak: rnd(0.1, 0.22), a: 0.001, d: 0.04 });
    }
  },
  ui_move(v, t, p) {
    tone(v, 'sine', 1250 * p, t, { peak: 0.6, a: 0.001, d: 0.035 });
    tone(v, 'triangle', 2500 * p, t, { peak: 0.12, a: 0.001, d: 0.02 });
  },
  ui_select(v, t, p) { [84, 91].forEach((m, i) => fm(v, mtof(m) * p, t + i * 0.07, { ratio: 3.5, index: 0.8, idxDecay: 0.2, peak: 0.45, d: i ? 0.4 : 0.15 })); },
  ui_back(v, t, p) { [79, 72].forEach((m, i) => tone(v, 'triangle', mtof(m) * p, t + i * 0.065, { peak: 0.45, a: 0.003, d: i ? 0.16 : 0.07, lp: 2200 })); },
  pause(v, t, p) {
    tone(v, 'sine', 880 * p, t, { to: 440 * p, glide: 0.1, peak: 0.35, a: 0.003, d: 0.12 });
    [76, 83].forEach((m) => fm(v, mtof(m) * p, t + 0.08, { ratio: 4, index: 0.8, idxDecay: 0.05, peak: 0.25, d: 0.4 }));
  },
  medal(v, t, p) {
    [88, 95].forEach((m, i) => fm(v, mtof(m) * p, t + i * 0.012, { ratio: 3.5, index: 1.2, idxDecay: 0.9, peak: 0.35, d: 1.3 }));
    [93, 96, 100, 103].forEach((m, i) => tone(v, 'sine', mtof(m) * p, t + 0.12 + i * 0.05, { peak: 0.06, a: 0.001, d: 0.12 }));
  },
  win(v, t, p, o, semi) {
    const d = sub(v), r = kroot(60) + semi, T = t + 1.05;
    duckMusic(0.65, 2.3);
    [[0, 7], [0.11, 12], [0.22, 16], [0.33, 19]].forEach(([dt, iv]) => { INS.lead(d, t + dt, r + iv, 0.1, 0.9); INS.mal(d, t + dt, r + iv + 12, 0.1, 0.6); });
    INS.brass(d, t + 0.45, [r + 12, r + 16, r + 19, r + 24], 0.28, 1); INS.lead(d, t + 0.45, r + 24, 0.3, 1);
    INS.brass(d, t + 0.8, [r + 17, r + 21, r + 24], 0.1, 0.8); INS.lead(d, t + 0.8, r + 21, 0.1, 0.9);
    INS.brass(d, t + 0.92, [r + 19, r + 23, r + 26], 0.1, 0.8); INS.lead(d, t + 0.92, r + 23, 0.1, 0.9);
    for (let i = 0; i < 8; i++) INS.snare(d, t + 0.45 + i * 0.075, 0, 0, 0.2 + i * 0.08);
    INS.brass(d, T, [r, r + 7, r + 12, r + 16, r + 19], 1.0, 1.1); INS.lead(d, T, r + 24, 1.0, 1);
    INS.pad(d, T, [r, r + 7, r + 12, r + 16], 0.9, 0.8);
    INS.kick(d, T, 0, 0, 1); INS.crash(d, T, 0, 0, 0.9); INS.timp(d, T, r - 24, 0, 0.8);
    for (let i = 0; i < 8; i++) INS.bell(d, T + 0.1 + i * 0.05, r + 24 + [0, 4, 7, 12][i % 4] + (i >= 4 ? 12 : 0), 0.2, 0.35);
    hold(v, t, T + 1.6);
  },
};

// looping sfx (sources run until loop(name, false))
const LOOPS = {
  // gentle forest air: wind moving through leaves
  forest: [0.2, 0.2, (v, t) => {
    const n = noise(v, 'pink', t, Infinity), f = filt(v, 'bandpass', 520, 0.6), l = osc(v, 'sine', 0.11, t, Infinity), lg = gain(v, 260);
    l.connect(lg); lg.connect(f.frequency); n.connect(f);
    const am = gain(v, 0.6), l2 = osc(v, 'sine', 0.07, t, Infinity), lg2 = gain(v, 0.3); l2.connect(lg2); lg2.connect(am.gain); f.connect(am); am.connect(v.out);
    const n2 = noise(v, 'white', t, Infinity), f2 = filt(v, 'highpass', 4200, 0.7), g2 = gain(v, 0.05), l3 = osc(v, 'sine', 0.19, t, Infinity), lg3 = gain(v, 0.04);
    l3.connect(lg3); lg3.connect(g2.gain); n2.connect(f2); f2.connect(g2); g2.connect(v.out);
  }],
  wallslide: [0.35, 0.03, (v, t) => {
    const n = noise(v, 'pink', t, Infinity), f = filt(v, 'bandpass', 2600, 0.9), am = gain(v, 0.75), l = osc(v, 'sine', 9, t, Infinity), lg = gain(v, 0.25);
    l.connect(lg); lg.connect(am.gain); n.connect(f); f.connect(am); am.connect(v.out);
    const n2 = noise(v, 'white', t, Infinity), f2 = filt(v, 'highpass', 5000, 0.7), g2 = gain(v, 0.22);
    n2.connect(f2); f2.connect(g2); g2.connect(v.out);
  }],
  glide: [0.32, 0.1, (v, t) => {
    const n = noise(v, 'pink', t, Infinity), f = filt(v, 'bandpass', 800, 0.7), l = osc(v, 'sine', 0.35, t, Infinity), lg = gain(v, 350);
    l.connect(lg); lg.connect(f.frequency); n.connect(f); f.connect(v.out);
    const n2 = noise(v, 'white', t, Infinity), f2 = filt(v, 'highpass', 3000, 0.7), g2 = gain(v, 0.12), l2 = osc(v, 'sine', 0.21, t, Infinity), lg2 = gain(v, 0.08);
    l2.connect(lg2); lg2.connect(g2.gain); n2.connect(f2); f2.connect(g2); g2.connect(v.out);
  }],
  rumble: [0.65, 0.05, (v, t) => {
    const am = gain(v, 0.7), l = osc(v, 'sine', 5.5, t, Infinity), lg = gain(v, 0.3);
    l.connect(lg); lg.connect(am.gain); am.connect(v.out);
    const n = noise(v, 'brown', t, Infinity), f = filt(v, 'lowpass', 170, 1); n.connect(f); f.connect(am);
    const s = osc(v, 'sine', 41, t, Infinity), sg = gain(v, 0.3); s.connect(sg); sg.connect(am);
    const n2 = noise(v, 'pink', t, Infinity), f2 = filt(v, 'bandpass', 260, 0.8), g2 = gain(v, 0.45); n2.connect(f2); f2.connect(g2); g2.connect(am);
  }],
};

function capVoices(name) {
  let list = active.get(name);
  if (!list) active.set(name, (list = []));
  const now = ctx.currentTime;
  for (let i = list.length - 1; i >= 0; i--) if (list[i].dead || list[i].end < now) list.splice(i, 1);
  while (list.length >= MAX_VOICES) {
    const old = list.shift(), p = old.out.gain;
    try { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(0, now + 0.03); } catch (_) { /* ok */ }
    setTimeout(() => finish(old), 80);
  }
  return list;
}

// ---------------------------------------------------------------------------------------------
// visibility: pause the whole context (and therefore musicBeat) while the tab is hidden
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try {
      if (document.hidden) {
        if (ctx.state === 'running') { autoSuspended = true; ctx.suspend().catch(() => {}); }
      } else if (autoSuspended) {
        autoSuspended = false; ctx.resume().then(tick, () => {});
      }
    } catch (e) { warn(e); }
  });
}

// ---------------------------------------------------------------------------------------------
export const audio = {
  unlock() {
    if (!AC) return;
    try {
      if (!ctx) init();
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (ctx.state !== 'running' && ctx.state !== 'closed' && !hidden) { autoSuspended = false; ctx.resume().catch(() => {}); }
      if (!primed) {                                   // iOS: play one silent sample inside the gesture
        primed = true;
        const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(ctx.destination); s.onended = () => s.disconnect(); s.start(0);
      }
      if (pendingMusic) { const p = pendingMusic; pendingMusic = null; requestMusic(p.id, p.fromBeat, p.fadeIn); }
    } catch (e) { warn(e); }
  },

  get ready() { return !!ctx && ctx.state === 'running'; },

  sfx(name, opts = {}) {
    if (!ctx || !B || autoSuspended) return;         // hidden tab: drop, don't queue up for resume
    try {
      const fn = SFX[name];
      if (!fn) return;
      const o = opts || {};
      const meta = META[name];
      const semi = clamp(num(o.pitch, 0), -36, 36), p = Math.pow(2, semi / 12);
      let t = ctx.currentTime + 0.005;
      const q = o.quantize;
      if ((q === 8 || q === 16) && M) {
        const grid = (M.spb * 4) / q, k = Math.ceil((t - M.t0) / grid - 1e-4), tq = M.t0 + k * grid;
        if (tq > t) t = tq;
      }
      const list = capVoices(name);
      const v = voice(B.sfx, meta[0] * clamp(num(o.vol, 1), 0, 4), clamp(num(o.pan, 0), -1, 1), meta[1]);
      fn(v, t, p, o, semi);
      if (v.n === 0) finish(v); else list.push(v);
    } catch (e) { warn(e); }
  },

  loop(name, on, opts = {}) {
    if (!ctx || !B || !LOOPS[name]) return;
    try {
      const o = opts || {}, L = loops.get(name), now = ctx.currentTime;
      const [base, rev, make] = LOOPS[name];
      const level = base * clamp(num(o.vol, 1), 0, 4);
      if (on) {
        if (L) {
          const g = L.v.out.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(level, now + 0.08);
          if (L.v.panner && typeof o.pan === 'number') L.v.panner.pan.setTargetAtTime(clamp(num(o.pan, 0), -1, 1), now, 0.03);
          return;
        }
        const v = voice(B.sfx, 0.0001, clamp(num(o.pan, 0), -1, 1) || 0.0001, rev);
        const t = now + 0.005;
        make(v, t);
        v.out.gain.setValueAtTime(0.0001, t); v.out.gain.linearRampToValueAtTime(level, t + 0.08);
        loops.set(name, { v });
      } else if (L) {
        loops.delete(name);
        const g = L.v.out.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.15);
        for (const s of L.v.srcs.slice()) { try { s.stop(now + 0.2); } catch (_) { /* ok */ } }
      }
    } catch (e) { warn(e); }
  },

  playMusic(id, { fromBeat = 0, fadeIn = 0.3 } = {}) {
    try {
      if (!getSong(id) && !isTrack(id)) return;
      if (!ctx || !B) {
        if (AC) { pendingMusic = { id, fromBeat, fadeIn }; if (hasTrack(id)) fetchTrack(id).catch(() => {}); }   // start the download early
        return;
      }
      requestMusic(id, fromBeat, fadeIn);
    } catch (e) { warn(e); }
  },

  stopMusic({ fadeOut = 0.4 } = {}) {
    try {
      pendingMusic = null; wantId = null; reqSeq++;
      if (!ctx) return;
      const fo = Math.max(0, num(fadeOut, 0.4));
      if (F) fadeTrack(F, fo);
      if (M) { fadeSong(M, fo); M = null; }
    } catch (e) { warn(e); }
  },

  musicBeat() {
    try {
      if (!ctx) return -1;
      if (!M) return F ? (ctx.currentTime - F.t0) * 2 : -1;     // a recording: a steady 120 a minute (nothing is timed to it)
      const lat = ctx.outputLatency || ctx.baseLatency || 0;
      let b = (ctx.currentTime - lat - M.t0) / M.spb;
      if (!(b >= M.fromBeat)) b = M.fromBeat;
      if (M.song.loop) b %= M.song.bars * 4;
      return b;
    } catch (e) { warn(e); return -1; }
  },

  musicInfo(id) {
    try {
      const s = getSong(id) || (isTrack(id) ? getSong(TRACKS[id].synth) : null);
      if (!s) return null;
      return { bpm: s.bpm, beatsPerBar: 4, bars: s.bars, loop: s.loop, key: s.key, mode: s.mode, scale: s.scale.slice(), sections: s.sections.map((x) => ({ ...x })) };
    } catch (e) { warn(e); return null; }
  },

  // for checks and the sound test page: what is really sounding right now
  musicState() {
    return {
      want: wantId, file: F ? F.id : null, synth: M ? M.id : null, pending: pendingMusic ? pendingMusic.id : null,
      decoded: Object.keys(TR).filter((id) => TR[id].buf), downloaded: Object.keys(TR).filter((id) => TR[id].bytes),
      loop: F ? [+trackRec(F.id).loopStart.toFixed(4), +trackRec(F.id).loopEnd.toFixed(4)] : null,
    };
  },
  sfxNames() { return Object.keys(SFX); },
  musicIds() { return Object.keys(TRACKS).concat(Object.keys(SONG_DEFS).filter((id) => !isTrack(id))); },

  // the song the game asked for last (a recording may still be loading, with its synth stand-in playing)
  currentMusic() { return wantId || (M ? M.id : pendingMusic ? pendingMusic.id : null); },

  setMuted(m) {
    muted = !!m;
    try { if (ctx && B) setBus([B.master.gain], muted ? 0 : vol.master); } catch (e) { warn(e); }
  },
  isMuted() { return muted; },

  setVolume({ master, music, sfx } = {}) {
    try {
      if (typeof master === 'number' && Number.isFinite(master)) vol.master = clamp(master, 0, 1);
      if (typeof music === 'number' && Number.isFinite(music)) vol.music = clamp(music, 0, 1);
      if (typeof sfx === 'number' && Number.isFinite(sfx)) vol.sfx = clamp(sfx, 0, 1);
      if (!ctx || !B) return;
      setBus([B.master.gain], muted ? 0 : vol.master);
      setBus([B.mus.dry.gain, B.mus.wet.gain], vol.music);
      setBus([B.sfx.dry.gain, B.sfx.wet.gain], vol.sfx);
    } catch (e) { warn(e); }
  },

  duck(amount = 0.5, seconds = 0.4) {
    try { duckMusic(amount, seconds); } catch (e) { warn(e); }
  },
};
