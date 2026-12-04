// Level = tile grid parsed from text rows + entity spawn list + collision helpers.
export const T = 48;

// Tile codes
export const EMPTY = 0, GROUND = 1, STONE = 2, LOG = 3, PLANK = 4, THORN = 5;
const TILE_CHARS = { '#': GROUND, 'R': STONE, '=': LOG, '-': PLANK, '^': THORN };
// Characters that spawn entities (tile stays empty)
const ENTITY_CHARS = {
  'o': 'glimmer', '*': 'gem', 'J': 'jar', 'M': 'mushroom', 'e': 'walker', 'f': 'flyer', 'F': 'flyerV',
  'h': 'spiky', 'C': 'checkpoint', 'P': 'start', 'G': 'goal', 'H': 'heart', 'B': 'breakable',
  'X': 'crumble', 'm': 'moverH', 'v': 'moverV', 'S': 'sign', 'w': 'waterfall', 'T': 'bigtree',
  'K': 'pillar', 'A': 'arch', 'b': 'beast', 'n': 'note', 'p': 'pole', 'L': 'lantern', 'k': 'knock',
  'u': 'spring', 'd': 'drummer', 'U': 'urchin', 'j': 'jelly',
  '1': 'blade', '2': 'bow', 's': 'skeleton', 'z': 'skeletonW', 'Z': 'boss', 'q': 'mage',
  'y': 'jellyH', 'O': 'urchinV',
};

export class Level {
  constructor(def) {
    this.def = def;
    const rows = def.map;
    this.rows = rows.length;
    this.cols = Math.max(...rows.map((r) => r.length));
    this.w = this.cols * T;
    this.h = this.rows * T;
    this.tiles = new Uint8Array(this.cols * this.rows);
    this.spawns = [];
    this.solids = [];   // dynamic solid rectangles {x,y,w,h,oneWay,active,dx,dy}
    let signIdx = 0;
    for (let ty = 0; ty < this.rows; ty++) {
      const row = rows[ty];
      for (let tx = 0; tx < this.cols; tx++) {
        const ch = row[tx] || '.';
        if (TILE_CHARS[ch] !== undefined) { this.tiles[ty * this.cols + tx] = TILE_CHARS[ch]; continue; }
        const type = ENTITY_CHARS[ch];
        if (type) {
          const s = { type, tx, ty, x: tx * T + T / 2, y: ty * T + T / 2 };
          this.spawns.push(s);
        }
      }
    }
    // signs get their text in left-to-right order
    this.spawns.filter((s) => s.type === 'sign').sort((a, b) => a.tx - b.tx || a.ty - b.ty)
      .forEach((s) => { s.text = (def.signs || [])[signIdx++] || ''; });
    this.start = this.spawns.find((s) => s.type === 'start') || { x: 2 * T, y: (this.rows - 3) * T };
  }

  get(tx, ty) {
    if (tx < 0 || tx >= this.cols) return ty < this.rows ? GROUND : EMPTY; // side walls
    if (ty < 0) return EMPTY;
    if (ty >= this.rows) return EMPTY;
    return this.tiles[ty * this.cols + tx];
  }
  set(tx, ty, v) { if (tx >= 0 && tx < this.cols && ty >= 0 && ty < this.rows) this.tiles[ty * this.cols + tx] = v; }
  isSolid(tx, ty) { const c = this.get(tx, ty); return c === GROUND || c === STONE; }
  isOneWay(tx, ty) { const c = this.get(tx, ty); return c === LOG || c === PLANK; }
  isThorn(tx, ty) { return this.get(tx, ty) === THORN; }
  // for rendering: solid-looking neighbours
  isFilled(tx, ty) {
    if (ty >= this.rows) return this.isFilled(tx, this.rows - 1);
    if (tx < 0 || tx >= this.cols) return false;
    const c = this.tiles[ty * this.cols + tx];
    return c === GROUND || c === STONE;
  }

  addSolid(s) { s.active = s.active !== false; s.dx = s.dx || 0; s.dy = s.dy || 0; this.solids.push(s); return s; }

  // ---- Body movement. b = {x (centre), y (feet), w, h, dropThrough} ----
  moveX(b, dx) {
    if (dx === 0) return null;
    b.x += dx;
    const top = b.y - b.h + 1, bot = b.y - 1;
    const ty0 = Math.floor(top / T), ty1 = Math.floor(bot / T);
    if (dx > 0) {
      const tx = Math.floor((b.x + b.w / 2 - 0.0001) / T);
      for (let ty = ty0; ty <= ty1; ty++) if (this.isSolid(tx, ty)) { b.x = tx * T - b.w / 2; return 'tile'; }
    } else {
      const tx = Math.floor((b.x - b.w / 2) / T);
      for (let ty = ty0; ty <= ty1; ty++) if (this.isSolid(tx, ty)) { b.x = (tx + 1) * T + b.w / 2; return 'tile'; }
    }
    const l = b.x - b.w / 2, r = b.x + b.w / 2;
    for (const s of this.solids) {
      if (!s.active || s.oneWay) continue;
      if (r > s.x && l < s.x + s.w && bot > s.y && top < s.y + s.h) {
        if (dx > 0) b.x = s.x - b.w / 2; else b.x = s.x + s.w + b.w / 2;
        return s;
      }
    }
    return null;
  }

  // Returns null, 'tile', 'ceil' or the dynamic solid landed on.
  moveY(b, dy) {
    if (dy === 0) return null;
    const prevBottom = b.y;
    b.y += dy;
    const l = b.x - b.w / 2 + 1, r = b.x + b.w / 2 - 1;
    const tx0 = Math.floor(l / T), tx1 = Math.floor(r / T);
    if (dy > 0) {
      const ty = Math.floor((b.y - 0.0001) / T);
      for (let tx = tx0; tx <= tx1; tx++) {
        if (this.isSolid(tx, ty) || (this.isOneWay(tx, ty) && !b.dropThrough && prevBottom <= ty * T + 0.5)) {
          b.y = ty * T; return 'tile';
        }
      }
      for (const s of this.solids) {
        if (!s.active) continue;
        if (s.oneWay && b.dropThrough) continue;
        if (r > s.x && l < s.x + s.w && prevBottom <= s.y + 0.5 + Math.max(0, -s.dy) && b.y >= s.y) { b.y = s.y; return s; }
      }
    } else {
      const top = b.y - b.h;
      const ty = Math.floor(top / T);
      for (let tx = tx0; tx <= tx1; tx++) if (this.isSolid(tx, ty)) { b.y = (ty + 1) * T + b.h; return 'ceil'; }
      for (const s of this.solids) {
        if (!s.active || s.oneWay) continue;
        if (r > s.x && l < s.x + s.w && top < s.y + s.h && b.y > s.y + s.h) { b.y = s.y + s.h + b.h; return 'ceil'; }
      }
    }
    return null;
  }

  // Is a box (centre x, feet y) free of solid tiles and solid platforms?
  boxFree(x, y, w, h) {
    const l = x - w / 2, r = x + w / 2, top = y - h, bot = y;
    const tx0 = Math.floor(l / T), tx1 = Math.floor((r - 0.001) / T), ty0 = Math.floor(top / T), ty1 = Math.floor((bot - 0.001) / T);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (this.isSolid(tx, ty)) return false;
    for (const s of this.solids) if (s.active && !s.oneWay && r > s.x && l < s.x + s.w && bot > s.y && top < s.y + s.h) return false;
    return true;
  }

  // Is there solid ground (or one-way) directly below point (x, y)?
  groundAt(x, y) {
    const tx = Math.floor(x / T), ty = Math.floor((y + 2) / T);
    if (this.isSolid(tx, ty) || this.isOneWay(tx, ty)) return true;
    for (const s of this.solids) if (s.active && x > s.x && x < s.x + s.w && Math.abs(s.y - y) < 4) return true;
    return false;
  }
  wallAt(x, y) { return this.isSolid(Math.floor(x / T), Math.floor(y / T)); }

  // Does box overlap thorns? (thorn hit area = lower 62% of the tile)
  touchesThorns(b) {
    const l = b.x - b.w / 2 + 3, r = b.x + b.w / 2 - 3, top = b.y - b.h + 4, bot = b.y - 1;
    const tx0 = Math.floor(l / T), tx1 = Math.floor(r / T), ty0 = Math.floor(top / T), ty1 = Math.floor(bot / T);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (this.isThorn(tx, ty) && bot > ty * T + T * 0.38) return true;
    }
    return false;
  }
}
