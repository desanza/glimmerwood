// Level designs, painted with a tiny grid helper so they stay readable and easy to tweak.
// Tiles: # ground   R stone   = log (one-way)   - plank (one-way)   ^ thorns
// Things: P start  G gate  C checkpoint  S sign  o acorn  * gem  H heart  J jar (hangs from that tile)
//         e blinker  h gobbler (spiky)  f whirlie (sideways)  F whirlie (up/down)
//         u bounce pad  B breakable  X crumbling  m moving (sideways)  v moving (up/down)  w waterfall
function grid(w, h) {
  const g = Array.from({ length: h }, () => new Array(w).fill('.'));
  const api = {
    w, h,
    fill(x0, y0, x1, y1, c) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && x < w && y >= 0 && y < h) g[y][x] = c;
      return api;
    },
    ground(x0, x1, top) { return api.fill(x0, top, x1, h - 1, '#'); },
    stone(x0, x1, top, bot = h - 1) { return api.fill(x0, top, x1, bot, 'R'); },
    put(x, y, str) { for (let i = 0; i < str.length; i++) if (str[i] !== ' ' && x + i < w) g[y][x + i] = str[i]; return api; },
    clear(x0, y0, x1, y1) { return api.fill(x0, y0, x1, y1, '.'); },
    get(x, y) { return x >= 0 && x < w && y >= 0 && y < h ? g[y][x] : '#'; },
    // acorn arc from x0 to x1, standing on row yBase, rising `height` tiles in the middle
    arc(x0, x1, yBase, height, c = 'o') {
      const n = x1 - x0;
      for (let i = 0; i <= n; i++) {
        const t = n ? i / n : 0.5;
        const y = Math.round(yBase - Math.sin(t * Math.PI) * height);
        if (y >= 0 && y < h && g[y][x0 + i] === '.') g[y][x0 + i] = c;
      }
      return api;
    },
    line(x0, y0, x1, y1, step = 1, c = 'o') {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i += step) {
        const x = Math.round(x0 + ((x1 - x0) * i) / (n || 1)), y = Math.round(y0 + ((y1 - y0) * i) / (n || 1));
        if (y >= 0 && y < h && x >= 0 && x < w && g[y][x] === '.') g[y][x] = c;
      }
      return api;
    },
    rows() { return g.map((r) => r.join('')); },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
// Level 1 · Sky Ruins: learn to run, jump, bounce, glide, wall-jump, punch and pound.
function skyRuins() {
  const W = 278, H = 20, G = 16;
  const b = grid(W, H);

  // A · start meadow
  b.ground(0, 34, G);
  b.put(4, G - 1, 'P').put(8, G - 1, 'S');
  b.arc(11, 16, G - 2, 2);
  b.stone(19, 21, G - 2, G - 1).put(19, G - 3, 'ooo');
  b.put(26, G - 1, 'e');
  b.put(28, G - 1, 'oooo');

  // B · first gaps
  b.put(35, G, 'w');
  b.arc(34, 39, G - 2, 3);
  b.ground(39, 47, G);
  b.put(44, G - 1, 'e');
  b.stone(48, 51, G - 3).put(48, G - 4, 'oooo');
  b.arc(51, 56, G - 5, 2);
  b.ground(56, 71, G - 1);
  b.put(52, G, 'w');

  // C · bounce pad up to the tower, jar 1 on top
  b.put(58, G - 2, 'S');
  b.put(61, G - 2, 'u');
  b.line(61, G - 4, 61, G - 8, 1);
  b.stone(64, 71, 8);
  b.put(64, 7, 'oo').put(66, 7, 'S');
  b.put(69, 5, 'J');

  // D · glide gap over the clouds
  b.put(72, 9, 'w');
  b.line(73, 7, 87, 14, 2);
  b.put(80, 6, '*');

  // E · checkpoint + wall-jump shaft
  b.ground(89, 140, G);
  b.put(91, G - 1, 'C').put(93, G - 1, 'S');
  b.stone(96, 97, 4, 13);
  b.stone(101, 104, 4);
  for (let i = 0; i < 5; i++) b.put(i % 2 ? 100 : 98, 13 - i * 2, 'o');
  b.put(102, 3, '*');

  // F · high plank bridge (whirlie) over a thorny lower path (gobbler)
  b.put(105, 4, '--------------');
  b.arc(106, 117, 3, 1);
  b.put(111, 1, 'f');
  b.stone(119, 122, 4, 12);
  b.put(119, 3, 'oooo');
  b.put(108, G - 1, '^^^');
  b.put(114, G - 1, 'h');
  b.arc(107, 111, G - 2, 3);

  // G · punch lesson, breakable wall, jar 2
  b.put(125, G - 1, 'S');
  b.put(131, G - 1, 'h');
  b.stone(136, 138, 4, 12);
  b.put(137, 13, 'B').put(137, 14, 'B').put(137, 15, 'B');
  b.put(139, G - 2, '*').put(140, G - 1, 'oo');
  b.put(140, 14, '==');
  b.stone(142, 146, 12, 12);
  b.put(142, 11, 'oo');
  b.put(144, 9, 'J');
  b.put(148, G - 1, 'H');

  // H · crumbling stones and moving platforms over the cloud sea
  b.ground(141, 149, G);
  b.put(150, G, 'w');
  b.put(151, 14, 'XXX');
  b.arc(150, 156, 12, 2);
  b.put(157, 13, 'm');
  b.arc(158, 165, 11, 2);
  b.put(166, 12, 'XXX');
  b.put(164, 7, 'F');
  b.put(165, 9, 'H');
  b.put(171, 14, 'v');
  b.line(172, 12, 172, 8, 1);

  // I · checkpoint 2, pound through the floor to the hidden jar
  b.ground(176, 205, 10);
  b.put(178, 9, 'C').put(182, 9, 'S');
  b.clear(186, 11, 196, 14);
  b.put(189, 10, 'BB');
  b.put(195, 10, '--');
  b.put(194, 13, '===');
  b.put(192, 11, 'J');
  b.put(186, 14, 'ooo').put(197, 9, 'ooo');
  b.put(201, 9, 'e');

  // J · bounce-pad finale over the big gap
  b.put(206, 10, 'w');
  b.stone(208, 210, 14, 15).put(209, 13, 'u');
  b.arc(210, 216, 9, 5);
  b.stone(215, 219, 11, 12).put(217, 10, 'u');
  b.arc(218, 223, 6, 4);
  b.stone(222, 226, 13, 14).put(224, 12, 'u');
  b.arc(225, 231, 9, 4);
  b.put(221, 2, '*');

  // K · home stretch and the gate
  b.ground(231, W - 1, G);
  b.put(236, G - 1, 'H');
  b.put(240, G - 1, 'e').put(247, G - 1, 'e');
  b.put(242, G - 1, 'oooo');
  b.stone(250, 252, G - 2, G - 1).put(250, G - 3, 'ooo');
  b.arc(253, 259, G - 2, 3);
  b.put(266, G - 1, 'G');

  return {
    id: 'sky', name: 'The Floating Wilds', theme: 'sky', terrain: 'sky', music: 'forest', bg: '#6fb2f2',
    tip: 'Gather the lost seeds and free the 3 critters. Read the signs to learn Moya’s moves.',
    map: b.rows(),
    signs: [
      { k: 'Run with ← →  ·  Jump with SPACE or ↑\nHold SHIFT to sprint', t: 'Run with the arrows · Jump with the big button' },
      { k: 'Blue pads launch you sky-high!', t: 'Blue pads launch you sky-high!' },
      { k: 'In the air, press JUMP again and HOLD it to glide', t: 'In the air, tap JUMP again and HOLD it to glide' },
      { k: 'Jump into a wall, then jump again to wall-jump up!', t: 'Jump into a wall, then jump again to wall-jump up!' },
      { k: 'Press X to punch. Hold ↑ to punch upward.\nSpiky monsters can’t be stomped!', t: 'Tap the fist to punch. Spiky monsters can’t be stomped!' },
      { k: 'In the air: hold ↓ and press X to GROUND POUND', t: 'Cracked floors hide secrets…' },
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// Level 2 · Lantern Groove: a music level. Zip runs by himself in time with the 'groove' song
// (120 BPM, 3 tiles per beat = 288 px/s). Every action sits on a beat, with room to be a little
// early or late: hazards start 1-2 tiles after the beat point and jumps always have a safe landing.
function lanternGroove() {
  const TPB = 3, BARS = 32, X0 = 8, H = 14, G = 10, PAD_V = 1275; // PAD_V: a bounce lasts exactly 2 beats
  const W = X0 + BARS * 4 * TPB + 30;
  const b = grid(W, H);
  const cues = [];
  const X = (beat) => X0 + Math.round(beat * TPB);
  b.ground(0, W - 1, G);
  b.put(X0, G - 1, 'P');

  const dot = (x, y) => { if (b.get(x, y) === '.') b.put(x, y, 'o'); };
  const acorn = (beat) => dot(X(beat), G - 1);
  const run = (bar, half = false) => { for (let i = 0; i < 4; i += half ? 0.5 : 1) acorn(bar * 4 + i); };
  // acorns along Zip's real jump arc when taking off on the beat
  const jumpArc = (beat) => {
    for (let t = 0.1; t < 0.72; t += 0.125) {
      const up = Math.min(t, 0.41), down = Math.max(0, t - 0.41);
      const h = 965 * up - 0.5 * 2350 * up * up - 0.5 * 3300 * down * down;
      dot(Math.floor((X(beat) * 48 + 24 + 288 * t) / 48), Math.floor((G * 48 - h - 22) / 48));
    }
  };
  const gap = (beat, w = 2) => { b.clear(X(beat) + 1, G, X(beat) + w, H - 1); jumpArc(beat); cues.push({ beat, type: 'jump' }); };
  const thorn = (beat) => { b.put(X(beat) + 2, G - 1, '^'); jumpArc(beat); cues.push({ beat, type: 'jump' }); };
  const enemy = (beat) => { b.put(X(beat) + 2, G - 1, 'e'); cues.push({ beat, type: 'punch' }); };
  const flyer = (beat) => { b.put(X(beat) + 2, G - 1, 'f'); cues.push({ beat, type: 'punch' }); };
  const cp = (beat) => b.put(X(beat), G - 1, 'C');
  const padH = (t) => { const tu = PAD_V / 2350; return t <= tu ? PAD_V * t - 0.5 * 2350 * t * t : (PAD_V * PAD_V) / 4700 - 0.5 * 3300 * (t - tu) * (t - tu); };
  // bounce pad: launches on the beat, lands 2 beats (6 tiles) later
  const pad = (beat, pit = 3) => {
    b.put(X(beat), G - 1, 'u');
    b.clear(X(beat) + 2, G, X(beat) + 1 + pit, H - 1);
    for (let i = 1; i <= 5; i++) dot(X(beat) + i, Math.floor((G * 48 - padH((i * 48) / 288) - 22) / 48));
    cues.push({ beat, type: 'pad' });
  };
  // bounce pad + long glide: press and hold jump at the top
  const glide = (beat, pit = 13) => {
    b.put(X(beat), G - 1, 'u');
    b.clear(X(beat) + 2, G, X(beat) + 1 + pit, H - 1);
    const tu = PAD_V / 2350, top = (PAD_V * PAD_V) / 4700;
    for (let i = 1; i <= 3; i++) dot(X(beat) + i, Math.floor((G * 48 - padH((i * 48) / 288) - 22) / 48));
    const xa = X(beat) * 48 + 24 + 288 * tu;
    for (let d = 40; d < top - 30; d += 26) dot(Math.floor((xa + (d / 115) * 288) / 48), Math.floor((G * 48 - (top - d) - 22) / 48));
    cues.push({ beat, type: 'pad' });
    cues.push({ beat: beat + tu * 2, type: 'glide', h: top });
  };

  // bars 0-7: learn the beat
  run(0); run(1);
  gap(8); acorn(10); acorn(11);
  gap(12); gap(14);
  acorn(16); enemy(17); acorn(18); enemy(19);
  gap(20); enemy(22); acorn(23);
  thorn(24); acorn(26); enemy(27);
  run(7);
  // bars 8-15
  cp(32); acorn(33); acorn(34); acorn(35);
  gap(36, 3); enemy(38); acorn(39);
  pad(40); acorn(43);
  enemy(44); enemy(45); flyer(46); acorn(47);
  gap(48); enemy(50); acorn(51);
  thorn(52); thorn(54);
  run(14); run(15, true);
  // bars 16-23: chorus
  cp(64); pad(65);
  enemy(68); acorn(69); enemy(70); acorn(71);
  enemy(72); enemy(73); enemy(74); acorn(75);
  gap(76); gap(78);
  cp(80); glide(81);
  enemy(91); gap(92, 3); gap(94);
  // bars 24-31: finale
  cp(96); thorn(97); enemy(99);
  gap(100); pad(102);
  acorn(105); enemy(106); enemy(107);
  gap(108); enemy(110); acorn(111);
  cp(112); pad(113);
  enemy(116); gap(118);
  run(30, true); run(31, true);
  b.put(X(128) + 4, G - 1, 'G');

  return {
    id: 'groove', name: 'The Forgotten Canopy', theme: 'festival', terrain: 'festival', bg: '#1a1440',
    mode: 'music', music: 'groove', songStart: 32, tilesPerBeat: TPB, still: true, padV: PAD_V, cues,
    tip: 'Moya runs to the beat!  Jump at the arrows, punch at the stars.',
    tipTouch: 'Moya runs to the beat!  Jump at the arrows, punch at the stars.',
    map: b.rows(), signs: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Level 3 · King's Chase: the Gobbler King chases Zip through sunset ruins; the screen scrolls
// on its own, so keep running!
function kingChase() {
  const W = 380, H = 18, G = 13;
  const b = grid(W, H);
  const hop = (x0) => { for (let i = 0; i <= 6; i++) b.put(x0 + i, Math.round(G - 3 - Math.sin((i / 6) * Math.PI) * 6), 'o'); };
  b.ground(0, 23, G);
  b.put(12, G - 1, 'P');
  b.put(15, G - 1, 'oooooo');
  // first gaps and monsters
  b.arc(23, 27, G - 2, 3); b.ground(27, 40, G);
  b.put(28, G - 1, 'e'); b.put(36, G - 1, 'ooo');
  b.put(33, G - 1, '^^'); b.arc(31, 36, G - 2, 3);
  b.arc(40, 45, G - 2, 3); b.ground(45, 58, G);
  b.stone(49, 51, G - 2, G - 1).put(49, G - 3, 'ooo');
  b.put(54, G - 1, 'oooo');
  // crumbling bridge
  b.put(59, G, 'XXXXXXXXXX'); b.put(59, G - 2, 'o.o.o.o.o.');
  b.ground(69, 76, G);
  b.put(70, G - 1, 'ooo');
  b.put(75, G - 1, 'u');
  for (let i = 0; i <= 6; i++) { const x = 76 + i, y = Math.round(G - 3 - Math.sin((i / 6) * Math.PI) * 6); b.put(x, y, 'o'); }
  // checkpoint, whirlies
  b.ground(83, 100, G);
  b.put(86, G - 1, 'C');
  b.put(92, G - 1, 'f'); b.put(97, G - 2, 'f');
  b.put(89, G - 1, 'ooo'); b.put(94, G - 3, 'oo');
  b.arc(100, 105, G - 2, 3); b.ground(105, 120, G);
  // log steps with a gem on top
  b.put(108, G - 3, '===').put(113, G - 6, '===');
  b.put(108, G - 4, 'ooo').put(114, G - 7, '*');
  b.put(118, G - 1, 'h');
  b.arc(120, 125, G - 2, 4); b.ground(125, 140, G);
  b.put(130, G - 1, '^^').arc(128, 133, G - 2, 3);
  b.put(135, G - 1, 'e'); b.put(137, G - 1, 'ooo');
  // crumbling bridge 2
  b.put(141, G, 'XXXXXXXXXX'); b.put(141, G - 2, '.o.o.o.o.o');
  // checkpoint, low tunnel with a monster inside
  b.ground(151, 168, G);
  b.put(153, G - 1, 'C');
  b.stone(158, 166, 0, G - 3);
  b.put(158, G - 1, 'ooo'); b.put(163, G - 1, 'e'); b.put(165, G - 1, 'oo');
  b.put(168, G - 1, 'u');
  for (let i = 0; i <= 6; i++) { const x = 169 + i, y = Math.round(G - 3 - Math.sin((i / 6) * Math.PI) * 6); b.put(x, y, 'o'); }
  b.ground(176, 202, G);
  b.put(182, G - 1, '^^^').arc(180, 186, G - 2, 4);
  b.put(189, G - 1, 'e'); b.put(194, G - 1, 'f');
  b.put(197, G - 1, 'oooo');
  // pad hops over the cloud gap
  b.put(201, G - 1, 'u');
  for (let i = 0; i <= 6; i++) { const x = 202 + i, y = Math.round(G - 3 - Math.sin((i / 6) * Math.PI) * 6); b.put(x, y, 'o'); }
  b.stone(209, 213, G, G + 1).put(212, G - 1, 'u');
  for (let i = 0; i <= 6; i++) { const x = 213 + i, y = Math.round(G - 3 - Math.sin((i / 6) * Math.PI) * 6); b.put(x, y, 'o'); }
  b.put(210, G - 1, 'C');
  // --- part two: the King gets angrier ---
  b.ground(220, 236, G);
  b.put(224, G - 1, 'H');
  b.put(227, G - 1, 'e'); b.put(231, G - 1, '^^'); b.arc(229, 234, G - 2, 3);
  // long crumbling bridge with whirlies overhead
  b.put(237, G, 'XXXXXXXXXXXXXX'); b.put(237, G - 2, 'o.o.o.o.o.o.o.');
  b.put(242, G - 5, 'f'); b.put(248, G - 5, 'f');
  b.ground(251, 263, G);
  b.put(253, G - 1, 'C');
  b.put(256, G - 1, 'e'); b.put(258, G - 1, 'ooo');
  // bounce up the tower, then glide over the big gap
  b.put(262, G - 1, 'u'); b.line(262, G - 3, 262, G - 7, 1);
  b.stone(264, 268, G - 7);
  b.put(265, G - 8, 'oo*');
  b.line(270, G - 8, 286, G - 2, 2);
  b.ground(287, 310, G);
  b.put(289, G - 1, 'C');
  // second tunnel: two monsters to punch through
  b.stone(294, 304, 0, G - 3);
  b.put(292, G - 1, 'oo'); b.put(297, G - 1, 'e'); b.put(301, G - 1, 'e'); b.put(303, G - 1, 'oo');
  b.put(306, G - 1, 'ooo');
  // last pad hops
  b.put(310, G - 1, 'u'); hop(311);
  b.stone(318, 322, G, G + 1).put(321, G - 1, 'u'); hop(322);
  // home stretch
  b.ground(329, W - 1, G);
  b.put(331, G - 1, 'H');
  b.put(335, G - 1, 'e').put(339, G - 1, 'h');
  b.put(342, G - 1, 'oooo');
  b.arc(347, 352, G - 2, 3); b.clear(348, G, 351, H - 1);
  b.put(355, G - 1, 'oooooo');
  b.put(367, G - 1, 'G');

  return {
    id: 'chase', name: 'The Hollow Kingdom', theme: 'ruins', terrain: 'ruins', bg: '#f0a070',
    mode: 'chase', music: 'chase', chaseSpeed: 320,
    tip: 'The Gobbler King is right behind you. Hold SHIFT to sprint and don’t stop!',
    tipTouch: 'The Gobbler King is right behind you. Keep running and don’t stop!',
    map: b.rows(), signs: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Level 4 · The Sunken Coast: an underwater swim through drowned temples. Moya steers freely:
// hold jump to rise, let go to sink. A winding tunnel is carved out of solid rock.
function sunkenCoast() {
  const W = 192, H = 27;
  const b = grid(W, H);
  b.fill(0, 0, W - 1, H - 1, '#');
  const open = (x, y) => b.get(x, y) === '.';
  const carve = (cx, cy, r) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x - cx) ** 2 + ((y - cy) * 1.12) ** 2 <= r * r && x > 1 && x < W - 2 && y > 1 && y < H - 2) b.put(x, y, '.');
    }
  };
  const tunnel = (x0, y0, x1, y1, r0, r1 = r0) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2); for (let i = 0; i <= n; i++) { const t = i / n; carve(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t); } };
  const path = [[7, 9], [20, 9], [30, 16], [44, 18], [56, 10], [70, 8], [82, 15], [96, 19], [110, 11], [124, 8], [138, 15], [152, 18], [166, 12], [181, 12]];
  path.forEach((pt, i) => { if (i) tunnel(path[i - 1][0], path[i - 1][1], pt[0], pt[1], 3.3 + (i % 3) * 0.35, 3.3 + ((i + 1) % 3) * 0.35); });
  for (const [x, y, r] of [[7, 9, 4.2], [44, 18, 5.6], [96, 19, 5.8], [152, 18, 5.6], [181, 12, 5.2]]) carve(x, y, r);   // start, three halls, goal hall
  // side pockets with treasures
  tunnel(30, 16, 23, 19, 2.3); tunnel(82, 15, 89, 8, 2.3); tunnel(138, 15, 146, 9, 2.3);          // jars
  tunnel(56, 10, 62, 17, 2.1); tunnel(110, 11, 118, 18, 2.1);                                     // gems
  // drowned temple stretches are built of cut stone instead of rock
  for (const [x0, x1] of [[58, 80], [116, 134], [168, W - 1]]) for (let y = 0; y < H; y++) for (let x = x0; x <= x1; x++) if (b.get(x, y) === '#') b.put(x, y, 'R');

  const hollow = (x, y) => { const c = b.get(x, y); return c !== '#' && c !== 'R' && c !== 'B'; };
  const floorRow = (x, y) => { let r = y; while (r < H - 1 && hollow(x, r)) r++; return r - 1; };   // last open row above the floor
  const ceilRow = (x, y) => { let r = y; while (r > 0 && hollow(x, r)) r--; return r + 1; };       // first open row under the ceiling
  const dot = (x, y, c = 'o') => { if (open(x, y)) b.put(x, y, c); };

  // seeds along the way
  path.forEach((pt, i) => {
    if (!i) return;
    const [x0, y0] = path[i - 1], [x1, y1] = pt, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.6);
    for (let k = 1; k < n; k++) dot(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n));
  });
  b.put(7, 9, 'P');
  b.put(11, floorRow(11, 9), 'S');
  // treasures
  for (const [x, y] of [[23, 19], [89, 8], [146, 9]]) b.put(x, ceilRow(x, y), 'J');
  dot(62, 17, '*'); dot(118, 18, '*'); dot(181, 9, '*');
  for (const [x, y] of [[23, 20], [24, 20], [89, 10], [90, 10], [146, 11], [147, 11], [61, 16], [117, 17]]) dot(x, y);
  dot(76, 9, 'H'); dot(131, 10, 'H');
  // urchins sit near the walls, jellyfish drift across the halls
  for (const [x, y] of [[15, 7], [25, 14], [36, 19], [50, 12], [74, 6], [78, 14], [88, 19], [104, 16], [121, 6], [128, 10], [133, 14], [144, 19], [160, 13], [171, 14]]) dot(x, y, 'U');
  for (const [x, y] of [[41, 17], [47, 19], [93, 18], [99, 20], [149, 17], [155, 19], [68, 8], [112, 12], [164, 12]]) dot(x, y, 'j');
  // a cracked wall to punch through
  b.put(59, floorRow(59, 10), 'S');
  for (let y = 1; y < H - 1; y++) if (open(64, y) || b.get(64, y) === 'o') b.put(64, y, 'B');
  // checkpoints on the hall floors, the gate at the end
  for (const x of [46, 98, 140]) b.put(x, floorRow(x, x === 140 ? 15 : 19), 'C');
  b.put(183, floorRow(183, 12), 'G');

  return {
    id: 'coast', name: 'The Sunken Coast', theme: 'coast', terrain: 'coast', music: 'title', bg: '#1c7fae', mode: 'swim',
    tip: 'Hold JUMP to swim up, let go to sink. Steer with ← →. Keep clear of the urchins!',
    tipTouch: 'Hold the big button to swim up, let go to sink. Keep clear of the urchins!',
    map: b.rows(),
    signs: [
      { k: 'Hold SPACE to swim up · let go to sink\n← → to steer · X to punch', t: 'Hold the big button to swim up · let go to sink' },
      { k: 'A cracked wall blocks the temple. Punch through it!', t: 'A cracked wall blocks the temple. Punch through it!' },
    ],
  };
}

export const LEVELS = { sky: skyRuins(), groove: lanternGroove(), chase: kingChase(), coast: sunkenCoast() };
export const LEVEL_ORDER = ['sky', 'groove', 'chase', 'coast'];
