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
    id: 'sky', name: 'The Floating Wilds', theme: 'sky', terrain: 'sky', music: 'forest', musicAt: [[149, 'tense'], [176, 'forest']], bg: '#6fb2f2',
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
// Level 2 · The Forgotten Canopy: the big climb. Fully player-controlled and the most demanding
// regular level: a thorn tunnel, crumbling stones and moving platforms over the void, a tall
// wall-jump trunk, bounce pads, a wall to break, lifts up a cliff, a crumbling stair and one long
// glide to the gate. Nothing on the main path needs sprint or the ground pound.
// New symbols: 1 = blade, 2 = crossbow, s = skeleton (two hits).
function forgottenCanopy() {
  const W = 322, H = 24, G = 20;
  const b = grid(W, H);

  // A · lantern meadow: warm-up, with a blade to pick up
  b.ground(0, 37, G);
  b.put(4, G - 1, 'P');
  b.put(7, G - 1, 'ooo').put(11, G - 1, '1');
  b.put(15, G - 1, 'e');
  b.stone(19, 21, G - 2, G - 1).put(19, G - 3, 'ooo');
  b.put(25, G - 1, 's');
  b.arc(27, 32, G - 2, 2);
  b.put(34, G - 1, 'e');

  // B · first pit, then the thorn tunnel: the low stone roof cuts every jump short
  b.put(38, G, 'w');
  b.arc(37, 41, G - 2, 3);
  b.ground(41, 63, G);
  b.put(43, G - 1, 'C');
  b.stone(46, 59, G - 6, G - 5);
  b.put(48, G - 1, '^^').put(53, G - 1, '^^').put(57, G - 1, '^');
  b.put(51, G - 1, 'h');
  b.put(45, G - 1, 'oo').put(50, G - 2, 'oo').put(55, G - 2, 'o');
  // two logs lead back up onto the roof: seeds, a gem and the first jar
  b.put(60, G - 3, '==').put(62, G - 6, '==');
  b.put(60, G - 4, 'o').put(62, G - 7, 'o');
  b.put(51, G - 7, 'oooo').put(47, G - 7, '*').put(56, G - 9, 'J');
  b.put(60, G - 1, 'S').put(62, G - 1, 'C');

  // C · the long drop: crumbling stones, a ferry and a lift over the void (pit 64..101)
  b.put(64, G, 'w');
  b.put(66, G - 1, 'XXX').put(66, G - 3, 'ooo');
  b.put(70, G - 2, 'm').put(72, G - 4, 'o.o.o');
  b.put(80, G - 3, 'XXX').put(80, G - 5, 'ooo');
  b.put(85, G - 2, 'v');
  b.line(86, G - 4, 86, G - 8, 1);
  b.put(86, G - 10, '*').put(84, G - 12, 'F');
  b.stone(91, 93, G - 6, G - 4);
  b.put(92, G - 7, 'H');
  b.put(95, G - 6, 'm').put(96, G - 8, 'o..o..o');
  b.ground(102, 118, G);

  // D · the hollow trunk: a tall wall-jump climb with one log to rest on
  b.put(104, G - 1, 'C').put(106, G - 1, 'e');
  b.stone(109, 110, 5, G - 3);
  b.stone(114, 118, 5);
  b.put(111, 12, '===');
  for (const [x, y] of [[111, 17], [113, 15], [111, 13], [113, 10], [111, 8], [113, 6]]) b.put(x, y, 'o');
  b.put(109, 2, 'J').put(116, 2, '*');
  b.put(117, 4, 'C');

  // E · canopy heights: a plank bridge under a whirlie, then three bounce pads over the void (pit 119..151)
  b.put(119, 5, '---------');
  b.put(120, 4, 'oo').put(124, 4, 'oo');
  b.put(123, 2, 'f');
  // (a pad throws you about 9 rows up, so these sit low enough to keep the top of the arc on screen)
  b.stone(130, 135, 11, 12).put(132, 10, 'u');
  b.stone(139, 143, 14, 15).put(141, 13, 'u');
  b.stone(146, 150, 11, 12).put(148, 10, 'u');
  b.line(132, 8, 132, 4, 1); b.line(134, 3, 139, 10, 1);
  b.line(141, 11, 141, 7, 1); b.line(143, 6, 146, 8, 1);
  b.line(148, 8, 148, 4, 1); b.line(151, 4, 157, 16, 2);
  b.put(129, 1, '*');
  b.put(144, 10, 'F');

  // F · the roots: under a hollow trunk (it also stops anyone gliding over this part), a crossbow,
  // whirlies over thorns, a wall to break and a short chimney up to the last jar
  b.ground(152, 216, G);
  b.stone(160, 163, 0, 13);
  b.put(161, G - 1, 'C').put(163, G - 1, 'H').put(165, G - 1, '2');
  b.put(167, G - 4, 'f').put(171, G - 6, 'f').put(175, G - 4, 'f');
  b.put(168, G - 1, '^^').put(173, G - 1, '^^');
  b.arc(166, 171, G - 2, 2).arc(171, 176, G - 2, 2);
  b.stone(178, 182, G - 9, G - 4);
  b.put(180, G - 3, 'B').put(180, G - 2, 'B').put(180, G - 1, 'B');
  b.put(183, G - 2, '*').put(184, G - 1, 'oo');
  b.stone(187, 188, G - 10, G - 3);
  b.stone(192, 194, G - 10, G - 3);
  b.put(190, G - 1, 'h').put(196, G - 1, 's');
  for (const [x, y] of [[189, G - 3], [191, G - 5], [189, G - 7], [191, G - 9]]) b.put(x, y, 'o');
  b.put(193, G - 13, 'J').put(187, G - 11, '*').put(192, G - 11, 'o');
  b.put(199, G - 1, 'C').put(201, G - 1, 'H').put(203, G - 1, 'S');

  // G · two lifts up a cliff over a bed of thorns, then a crumbling stair that climbs over the void
  b.put(206, G - 1, '^^^^^^^^^^');
  b.put(207, G - 2, 'v').put(208, G - 4, 'o').put(208, G - 6, 'o').put(208, G - 8, 'o');
  b.put(212, G - 5, 'v').put(213, G - 7, 'o').put(213, G - 9, 'o').put(213, G - 11, 'o');
  b.stone(217, 226, G - 9);
  b.put(216, G - 14, 'f');
  b.put(218, G - 10, 'H').put(219, G - 10, 'C');
  b.stone(221, 221, G - 10, G - 10);            // a low block keeps the skeleton away from where the lift lets you off
  b.put(224, G - 10, 's');
  b.put(227, G - 8, 'w');
  b.put(230, 9, 'XX').put(235, 7, 'XX').put(240, 7, 'XXXXX');
  b.put(230, 7, 'oo').put(235, 5, 'oo').put(241, 5, 'oo');
  b.put(237, 1, 'f');
  b.ground(248, 278, 12);          // too far and too high to reach by gliding from the cliff
  b.stone(254, 254, 11, 11);       // keeps the monsters off the spot where you land

  // H · the crown: a pad throws you up to cracked stones, then one long glide past the whirlies to the gate
  b.put(250, 11, 'C').put(252, 11, 'H');
  b.put(257, 11, 'h').put(260, 11, 's').put(262, 11, 'S');
  b.put(264, 11, 'u');
  b.line(264, 9, 264, 5, 1);
  b.put(268, 6, 'XXXX').put(268, 4, 'oooo');
  b.stone(274, 281, 5, 6);
  b.put(277, 4, 'C').put(279, 4, 'H');
  b.line(284, 5, 298, 17, 2);
  b.put(288, 9, 'f').put(293, 13, 'F').put(290, 2, '*');
  b.ground(300, W - 1, G);
  b.put(301, G - 1, 'ooo').put(305, G - 1, 'e').put(309, G - 1, 'h');
  b.arc(308, 313, G - 2, 2);
  b.put(315, G - 1, 'G');

  return {
    id: 'groove', name: 'The Forgotten Canopy', theme: 'festival', terrain: 'festival', bg: '#1a1440',
    music: 'canopy', musicAt: [[199, 'tense']],
    tip: 'The long climb through the lantern-lit canopy. Wall-jump, ride the lifts and glide to the gate.',
    tipTouch: 'The long climb through the lantern-lit canopy. Wall-jump, ride the lifts and glide to the gate.',
    map: b.rows(),
    signs: [
      { k: 'Cracked stones crumble soon after you land.\nWait for the ferry, then keep moving!', t: 'Cracked stones crumble soon after you land.\nWait for the ferry, then keep moving!' },
      { k: 'The lifts rise and fall over the thorns.\nStep on when a lift is low.', t: 'The lifts rise and fall over the thorns.\nStep on when a lift is low.' },
      { k: 'The pad throws you up to the cracked stones.\nHold on, then GLIDE to the gate!', t: 'The pad throws you up to the cracked stones.\nHold on, then GLIDE to the gate!' },
    ],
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
    mode: 'chase', music: 'chase', musicAt: [[220, 'boss']], chaseSpeed: 320,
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
    id: 'coast', name: 'The Sunken Coast', theme: 'coast', terrain: 'coast', music: 'coast', bg: '#1c7fae', mode: 'swim',
    tip: 'Hold JUMP to swim up, let go to sink. Steer with ← →. Keep clear of the urchins!',
    tipTouch: 'Hold the big button to swim up, let go to sink. Keep clear of the urchins!',
    map: b.rows(),
    signs: [
      { k: 'Hold SPACE to swim up · let go to sink\n← → to steer · X to punch', t: 'Hold the big button to swim up · let go to sink' },
      { k: 'A cracked wall blocks the temple. Punch through it!', t: 'A cracked wall blocks the temple. Punch through it!' },
    ],
  };
}

export const LEVELS = { sky: skyRuins(), groove: forgottenCanopy(), chase: kingChase(), coast: sunkenCoast() };
export const LEVEL_ORDER = ['sky', 'groove', 'chase', 'coast'];
