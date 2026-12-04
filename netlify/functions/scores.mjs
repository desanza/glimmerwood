// Shared leaderboard for MOYA: The Wild Between.
//   GET  /api/scores[?pub=<your public key>]  -> the boards (top 10 overall and per world, plus your own rows)
//   POST /api/scores  { id, name, level, seeds, jars, time, medal }  -> stores your best per world
// Data lives in Netlify Blobs as one small JSON document. Only the name a player types and their
// results are stored; the player id is a random token made in the browser and is kept only as a hash.
import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';

// keep in step with js/game/board.js
const WORLDS = { sky: { par: 240 }, groove: { par: 240 }, chase: { par: 100 }, coast: { par: 150 }, crypt: { par: 150 } };
const MEDAL_BONUS = [0, 100, 250, 500];
const LIMITS = { seeds: 400, jars: 5, timeMin: 15, timeMax: 3600 };
const MAX_PLAYERS = 500, TOP = 10, MAX_BODY = 600, MIN_GAP_MS = 1500;

const scoreOf = (level, seeds, jars, time, medal) =>
  Math.round(seeds * 10 + jars * 150 + Math.max(0, WORLDS[level].par - time) * 4 + MEDAL_BONUS[medal]);

const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const bad = (status, error) => json(status, { ok: false, error });
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v))));

function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.normalize('NFKC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, 16).join('').trim();
}
const pubOf = (id) => createHash('sha256').update(`moya:${id}`).digest('hex').slice(0, 12);

function totals(p) {
  let score = 0, seeds = 0, worlds = 0;
  for (const k of Object.keys(WORLDS)) if (p.w[k]) { score += p.w[k].s; seeds += p.w[k].sd; worlds++; }
  return { score, seeds, worlds };
}

// sorted rows for one board ('overall' or a world id)
function rowsFor(db, board) {
  const rows = [];
  for (const [pub, p] of Object.entries(db.players)) {
    if (board === 'overall') {
      const t = totals(p);
      if (t.worlds) rows.push({ pub, name: p.n, score: t.score, seeds: t.seeds, worlds: t.worlds, at: p.at });
    } else if (p.w[board]) {
      const r = p.w[board];
      rows.push({ pub, name: p.n, score: r.s, seeds: r.sd, jars: r.j, time: r.t, medal: r.m, at: r.at });
    }
  }
  rows.sort((a, b) => b.score - a.score || a.at - b.at);
  rows.forEach((r, i) => { r.rank = i + 1; delete r.at; });
  return rows;
}
function boardView(db, board, pub) {
  const rows = rowsFor(db, board);
  const mine = pub ? rows.find((r) => r.pub === pub) : null;
  return { top: rows.slice(0, TOP), count: rows.length, me: mine || null };
}

function storeFor(req) {
  // deploy-preview and local addresses get their own document, so tests never touch the real board
  const host = new URL(req.url).hostname;
  const scope = /--/.test(host) ? 'draft' : /^(localhost|127\.|\[::1\])/.test(host) ? 'dev' : 'live';
  const key = scope === 'live' ? 'board-v1' : `board-${scope}`;
  return { store: getStore({ name: 'moya-scores', consistency: 'strong' }), key, scope };
}
async function load(store, key) {
  const got = await store.getWithMetadata(key, { type: 'json' });
  const db = got && got.data && typeof got.data === 'object' && got.data.players ? got.data : { v: 1, players: {} };
  return { db, exists: !!got, etag: got ? got.etag : null };
}
// write only if nobody else wrote since we read (first write: only if still missing)
const guard = ({ exists, etag }) => (!exists ? { onlyIfNew: true } : etag ? { onlyIfMatch: etag } : {});

export default async (req) => {
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { allow: 'GET, POST, OPTIONS' } });
    const { store, key, scope } = storeFor(req);

    if (req.method === 'GET') {
      const q = new URL(req.url).searchParams.get('pub') || '';
      const pub = /^[0-9a-f]{12}$/.test(q) ? q : '';
      const { db } = await load(store, key);
      const boards = { overall: boardView(db, 'overall', pub) };
      for (const id of Object.keys(WORLDS)) boards[id] = boardView(db, id, pub);
      return json(200, { ok: true, scope, boards, players: Object.keys(db.players).length });
    }

    if (req.method !== 'POST') return bad(405, 'Use GET or POST.');
    if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return bad(413, 'Too much data.');
    const text = await req.text();
    if (text.length > MAX_BODY) return bad(413, 'Too much data.');
    let b;
    try { b = JSON.parse(text); } catch (e) { return bad(400, 'Not JSON.'); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return bad(400, 'Not an object.');
    if (typeof b.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(b.id)) return bad(400, 'Bad player id.');
    const name = cleanName(b.name);
    if (!name) return bad(400, 'A name is needed.');
    if (typeof b.level !== 'string' || !Object.hasOwn(WORLDS, b.level)) return bad(400, 'Unknown world.');
    for (const f of ['seeds', 'jars', 'time', 'medal']) if (!Number.isFinite(Number(b[f]))) return bad(400, `Bad ${f}.`);
    const seeds = clampInt(b.seeds, 0, LIMITS.seeds), jars = clampInt(b.jars, 0, LIMITS.jars), medal = clampInt(b.medal, 1, 3);
    const time = Math.round(Math.min(LIMITS.timeMax, Math.max(LIMITS.timeMin, Number(b.time))) * 100) / 100;
    const score = scoreOf(b.level, seeds, jars, time, medal);
    const pub = pubOf(b.id), now = Date.now();

    for (let attempt = 0; attempt < 5; attempt++) {
      const cur = await load(store, key), db = cur.db;
      let p = db.players[pub];
      if (p && now - p.at < MIN_GAP_MS) return bad(429, 'Slow down a little.');
      if (!p) {
        const ids = Object.keys(db.players);
        if (ids.length >= MAX_PLAYERS) {            // full: the weakest, oldest entry makes room
          ids.sort((x, y) => totals(db.players[x]).score - totals(db.players[y]).score || db.players[x].at - db.players[y].at);
          delete db.players[ids[0]];
        }
        p = db.players[pub] = { n: name, w: {}, at: now };
      }
      p.n = name; p.at = now;
      const old = p.w[b.level];
      const best = !old || score > old.s;
      if (best) p.w[b.level] = { s: score, sd: seeds, j: jars, t: time, m: medal, at: now };
      const res = await store.setJSON(key, db, guard(cur));
      if (!res.modified) continue;                  // someone else saved first: read again and retry
      const world = boardView(db, b.level, pub), overall = boardView(db, 'overall', pub);
      return json(200, {
        ok: true, pub, name, level: b.level, score, best,
        rank: world.me ? world.me.rank : null, count: world.count, bestScore: p.w[b.level].s,
        overall: overall.me ? { rank: overall.me.rank, score: overall.me.score, count: overall.count } : null,
      });
    }
    return bad(503, 'Busy, try again.');
  } catch (e) {
    console.error('scores function failed', e);
    return bad(500, 'Leaderboard is unavailable.');
  }
};

export const config = { path: '/api/scores' };
