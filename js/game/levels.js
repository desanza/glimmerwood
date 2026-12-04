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
    id: 'sky', name: 'Sky Ruins', theme: 'sky', terrain: 'sky', music: 'forest', bg: '#6fb2f2',
    map: b.rows(),
    signs: [
      { k: 'Run with ← →  ·  Jump with SPACE\nHold SHIFT to sprint', t: 'Run with the arrows · Jump with the green button' },
      { k: 'Blue pads launch you sky-high!', t: 'Blue pads launch you sky-high!' },
      { k: 'In the air, press JUMP again and HOLD it to glide', t: 'In the air, tap JUMP again and HOLD it to glide' },
      { k: 'Jump into a wall, then jump again to wall-jump up!', t: 'Jump into a wall, then jump again to wall-jump up!' },
      { k: 'Press X to punch. Hold ↑ to punch upward.\nSpiky monsters can’t be stomped!', t: 'Tap the fist to punch. Spiky monsters can’t be stomped!' },
      { k: 'In the air: hold ↓ and press X to GROUND POUND', t: 'Cracked floors hide secrets…' },
    ],
  };
}

export const LEVELS = { sky: skyRuins() };
export const LEVEL_ORDER = ['sky'];
