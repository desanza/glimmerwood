// Extra worlds, kept in their own file. Registered into LEVELS / LEVEL_ORDER at start-up.
import { LEVELS, LEVEL_ORDER } from './levels.js';

function grid(w, h) {
  const g = Array.from({ length: h }, () => new Array(w).fill('.'));
  const api = {
    w, h,
    fill(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && x < w && y >= 0 && y < h) g[y][x] = c; return api; },
    stone(x0, x1, top, bot = h - 1) { return api.fill(x0, top, x1, bot, 'R'); },
    put(x, y, str) { for (let i = 0; i < str.length; i++) if (str[i] !== ' ' && x + i < w && y >= 0 && y < h) g[y][x + i] = str[i]; return api; },
    clear(x0, y0, x1, y1) { return api.fill(x0, y0, x1, y1, '.'); },
    get(x, y) { return x >= 0 && x < w && y >= 0 && y < h ? g[y][x] : 'R'; },
    seeds(x0, x1, y, step = 1) { for (let x = x0; x <= x1; x += step) if (g[y][x] === '.') g[y][x] = 'o'; return api; },
    rows() { return g.map((r) => r.join('')); },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
// World 5 · The Bone Vaults: a dark dungeon built around the blade, the crossbow and skeletons.
function boneVaults() {
  const W = 236, H = 24, G = 18;
  const b = grid(W, H);
  b.fill(0, 0, W - 1, 2, 'R');                       // the roof
  b.stone(0, 1, 3, G - 1);                            // left wall

  // A · entrance hall: find the blade, meet the first skeletons
  b.stone(0, 34, G);
  b.put(4, G - 1, 'P').put(7, G - 1, 'S');
  b.put(11, G - 2, '1');
  b.seeds(13, 17, G - 1);
  b.put(20, G - 1, 's');
  b.seeds(23, 27, G - 1);
  b.put(29, G - 1, 's');
  b.put(32, G - 1, 'C');

  // B · the broken floor: thorns below, footholds above, a crumbling slab, then a moving platform
  b.stone(35, 57, 21).put(35, 20, '^'.repeat(23));
  b.stone(37, 40, 17, 17);                           // first foothold
  b.put(43, 16, 'XXX');                              // crumbling slab
  b.stone(48, 49, 15, 15);                           // a safe place to wait for the platform
  b.put(50, 15, 'm');                                // moving platform: rides across to the far side
  b.put(38, 16, 'oo').put(44, 15, 'o').put(48, 14, 'o').put(51, 14, 'o').put(53, 14, 'o').put(55, 14, 'o');
  b.put(45, 12, 'f').put(54, 11, 'f');
  b.stone(58, 71, 15);
  b.put(61, 14, 's').seeds(58, 60, 14);
  b.put(65, 14, 'C').put(63, 14, 'S');

  // C · the climb: wall-jump up the shaft to the upper gallery
  b.stone(67, 68, 5, 12);
  b.stone(72, 134, 8);
  for (let i = 0; i < 4; i++) b.put(i % 2 ? 71 : 69, 13 - i * 2, 'o');
  b.put(73, 3, 'J');

  // D · the gallery: take the crossbow, shoot the bats, fight the bone guards
  b.put(77, 7, 'S').put(79, 6, '2');
  b.seeds(81, 85, 7);
  b.put(86, 7, 'C');
  b.clear(90, 8, 92, 10).put(90, 10, '^^^');
  b.put(89, 5, 'o').put(91, 4, 'o').put(93, 5, 'o');
  b.put(97, 5, 'f').put(103, 4, 'f').put(108, 5, 'F');
  b.put(104, 7, 'q');                                 // a Bone Mage holds the middle of the gallery
  b.seeds(95, 107, 7, 2);
  b.put(112, 7, 'z').put(119, 7, 'z');
  b.put(116, 4, '*');
  b.clear(125, 8, 128, 10).put(125, 10, '^^^^').put(125, 8, '----');
  b.put(126, 6, 'oo');
  b.put(131, 7, 'H');

  // E · the stairs down and an ambush
  b.stone(135, 138, 10).stone(139, 142, 12).stone(143, 146, 14).stone(147, 150, 16);
  b.stone(135, 180, G);
  b.put(136, 9, 'o').put(140, 11, 'o').put(144, 13, 'o').put(148, 15, 'o');
  b.put(153, G - 1, 'C');
  b.put(158, G - 1, 's').put(162, G - 1, 's').put(167, G - 1, 's');
  b.put(165, 15, '==');
  b.stone(168, 172, 13, 13);
  b.put(170, 10, 'J').put(168, 12, 'oo').put(171, 12, 'q');   // a Bone Mage guards this jar
  b.put(173, G - 1, 's').put(176, G - 1, 'z');
  b.seeds(155, 160, G - 1, 2);

  // F · the vault: the last guards, then the Bone Captain in front of the gate
  b.stone(181, W - 1, G);
  b.put(178, G - 1, 'H').put(182, G - 1, 'C');
  b.seeds(184, 188, G - 1);
  b.stone(186, 190, 15, 15).put(188, 12, 'J').put(186, 14, 'oo');
  b.put(192, G - 1, 'z').put(197, G - 1, 's');
  b.put(199, G - 1, 'u').put(199, 9, '*');
  for (let y = 15; y >= 11; y--) b.put(199, y, 'o');
  b.put(201, 12, 'f');
  b.put(205, G - 1, 'H');
  b.put(218, G - 1, 'Z');
  b.put(227, G - 1, 'G');
  b.stone(231, W - 1, 3, G - 1);                     // right wall

  return {
    id: 'crypt', name: 'The Bone Vaults', theme: 'crypt', terrain: 'crypt', music: 'crypt', bg: '#141026',
    tip: 'Skeletons take two hits. Grab the blade, then the crossbow, and dash (V) through danger. Beat the Bone Captain to open the gate.',
    tipTouch: 'Skeletons take two hits. Grab the blade, then the crossbow, and dash (») through danger. Beat the Bone Captain to open the gate.',
    goal: 'Free 3 critters · Beat the Bone Captain',
    sections: [[35, 'The Broken Floor'], [58, 'The Climb'], [73, 'The Gallery'], [135, 'The Stairs'], [181, 'The Vault']],
    map: b.rows(),
    signs: [
      { k: 'Take the BLADE ahead: X swings it, and it hits twice as hard.\nSkeletons need two punches, or one cut.', t: 'Take the BLADE ahead: the fist button swings it.\nSkeletons need two punches, or one cut.' },
      { k: 'Climb the shaft: jump into a wall, then jump again.', t: 'Climb the shaft: jump into a wall, then jump again.' },
      { k: 'The CROSSBOW shoots with X. You get 15 bolts.\nBats never get close if you shoot first!', t: 'The CROSSBOW shoots with the fist button. You get 15 bolts.' },
    ],
  };
}

// place a symbol on an empty spot of an existing level
function place(def, x, y, ch) {
  const row = def.map[y];
  if (row && row[x] === '.') def.map[y] = row.slice(0, x) + ch + row.slice(x + 1);
}

// write a symbol whatever was there
function force(def, x, y, ch) {
  const row = def.map[y];
  if (row && x < row.length) def.map[y] = row.slice(0, x) + ch + row.slice(x + 1);
}

// Named sections (a small banner when the player reaches them), a one-line objective under the
// level name, and the extra danger in the later worlds.
function tuneWorlds() {
  const { sky, groove, chase, coast } = LEVELS;
  if (sky && !sky.sections) {
    sky.goal = 'Free 3 critters · Reach the gate';
    sky.sections = [[58, 'The Old Tower'], [89, 'The Shaft'], [106, 'The Rope Bridge'], [140, 'The Crumbling Span'], [176, 'The High Ground'], [231, 'The Gate']];
    place(sky, 264, 15, 'q');                          // a first Bone Mage, right in front of the gate
  }
  if (groove && !groove.sections) {
    groove.goal = 'Free 3 critters · Climb to the gate';
    groove.sections = [[44, 'The Thorn Tunnel'], [62, 'The Ferry Crossing'], [104, 'The Great Trunk'], [119, 'The Lantern Islands'], [152, 'The Root Maze'], [199, 'The Lifts'], [220, 'The Crumbling Stair'], [250, 'The High Plateau'], [282, 'The Last Glide']];
    place(groove, 216, 19, 'q');                       // its bolts cross the lift ride over the thorns
  }
  if (chase && !chase.sections) {
    chase.goal = 'Outrun the Gobbler King';
    chase.sections = [[59, 'The Falling Bridge'], [84, 'The Whirlie Hall'], [141, 'The Second Bridge'], [151, 'The Low Tunnel'], [201, 'The Cloud Gap'], [220, 'The King Gets Angry'], [287, 'The Last Tunnel'], [329, 'The Home Stretch']];
    chase.chaseFast = [220, 338];                      // from here the King is a touch faster than a plain run
    force(chase, 357, 12, '^'); force(chase, 358, 12, '^');   // thorns on the home stretch...
    place(chase, 362, 12, 'q');                        // ...and a Bone Mage in front of the gate
  }
  if (coast && !coast.sections) {
    coast.goal = 'Free 3 critters · Find the sea gate';
    coast.sections = [[36, 'The First Hall'], [58, 'The Drowned Temple'], [86, 'The Kelp Hall'], [116, 'The Sunken Colonnade'], [142, 'The Deep Hall'], [168, 'The Sea Gate']];
    // drifting jellyfish and bobbing urchins across the swim line
    place(coast, 43, 20, 'y'); place(coast, 96, 21, 'y'); place(coast, 152, 20, 'y');
    place(coast, 91, 16, 'O'); place(coast, 126, 8, 'O'); place(coast, 150, 17, 'O');
  }
}

export function registerExtraLevels() {
  if (!LEVELS.crypt) LEVELS.crypt = boneVaults();
  if (!LEVEL_ORDER.includes('crypt')) LEVEL_ORDER.push('crypt');
  tuneWorlds();
  // World 1 also shows the new toys: a blade and a skeleton after the first spiky monster,
  // and a crossbow with two bone guards in front of the gate.
  const sky = LEVELS.sky;
  if (sky && !sky.armed) {
    sky.armed = true;
    place(sky, 118, 14, '1'); place(sky, 122, 15, 's');
    place(sky, 234, 14, '2'); place(sky, 256, 15, 'z'); place(sky, 261, 15, 's');
    // a sign that teaches the dash, a few screens in (signs take their text in left-to-right order)
    if (sky.map[15][33] === '.') {
      place(sky, 33, 15, 'S');
      sky.signs.splice(1, 0, {
        k: 'Press V (or E) to DASH: a quick burst.\nNothing can hurt you while you dash, and\nmonsters you dash through take a hit.',
        t: 'Tap » to DASH: a quick burst.\nNothing can hurt you while you dash, and\nmonsters you dash through take a hit.',
      });
    }
  }
}
