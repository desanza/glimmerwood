// Player identity, the score formula and the shared leaderboard (Netlify function at /api/scores).
// Everything here degrades quietly: with no network or no function, results stay on this device.

// Par time (seconds) per world: keep in step with WORLDS in netlify/functions/scores.mjs.
// A new world needs one entry here and one there.
const PAR = { sky: 240, groove: 240, chase: 100, coast: 150, crypt: 150 };
export const WORLD_IDS = Object.keys(PAR);
const MEDAL_BONUS = [0, 100, 250, 500];
export const SCORE_RULE = 'Score = seeds ×10 + critters ×150 + 4 for every second under par + medal bonus';

// run = { seeds, jars, time, medal }
export function scoreFor(level, run) {
  const par = PAR[level] ?? 240;
  return Math.round(run.seeds * 10 + run.jars * 150 + Math.max(0, par - run.time) * 4 + MEDAL_BONUS[run.medal || 1]);
}

// ---------------------------------------------------------------------------------- the player
const PKEY = 'moya-player-v1';
let player = null;
export function getPlayer() {
  if (!player) {
    try { player = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { player = {}; }
    if (!player || typeof player !== 'object' || Array.isArray(player)) player = {};
    if (!player.runs || typeof player.runs !== 'object') player.runs = {};
  }
  return player;
}
function savePlayer() { try { localStorage.setItem(PKEY, JSON.stringify(player)); } catch (e) { /* private mode */ } }

export function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.normalize('NFKC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, 16).join('').trim();
}
function newId() {
  const a = new Uint8Array(18);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}
export const playerName = () => getPlayer().name || '';
export function setPlayerName(name) {
  const p = getPlayer(), n = cleanName(name);
  if (!n) return p.name || '';
  const changed = n !== p.name;
  p.name = n;
  if (!p.id) p.id = newId();
  savePlayer();
  if (changed) { cache = null; renaming = renameOnline().finally(() => { renaming = null; }); }
  return n;
}

// the best-scoring run per world on this device (what the leaderboard is built from)
export function recordRun(level, run) {
  const p = getPlayer(), score = scoreFor(level, run), old = p.runs[level];
  const best = !old || score > scoreFor(level, old);
  if (best) { p.runs[level] = { seeds: run.seeds, jars: run.jars, time: Math.round(run.time * 100) / 100, medal: run.medal || 1 }; savePlayer(); }
  return { score, best };
}

// ------------------------------------------------------------------------------------- the API
const API = '/api/scores';
let cache = null, cacheAt = 0, online = null, lastPost = 0, renaming = null, queue = Promise.resolve();
export const isOnline = () => online;

// A plain local file server (python -m http.server and the like) has no /api, and asking it would
// only put a 404 in the console. On a local address the game first looks for the marker header that
// netlify.toml adds to every file (so `netlify dev` counts); anywhere else it always asks.
const LOCAL = location.protocol === 'file:' || /^(localhost$|127\.|\[::1\]$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
let apiThere = null;
function hasApi() {
  if (!LOCAL) return Promise.resolve(true);
  if (location.protocol === 'file:') return Promise.resolve(false);
  if (!apiThere) {
    apiThere = fetch(new URL('favicon.svg', document.baseURI), { method: 'HEAD', cache: 'no-store' })
      .then((r) => r.headers.get('x-moya-api') === '1', () => false);
  }
  return apiThere;
}

async function call(method, body, query = '') {
  if (!(await hasApi())) throw new Error('no leaderboard here');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(API + query, {
      method, cache: 'no-store', signal: ctl.signal,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!(res.headers.get('content-type') || '').includes('application/json')) throw new Error('no leaderboard here');
    return { status: res.status, data: await res.json() };
  } finally { clearTimeout(timer); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendRun(level, run) {
  const p = getPlayer();
  if (!p.name || !p.id) return null;
  if (!(await hasApi())) { online = false; return null; }
  const gap = 1700 - (Date.now() - lastPost);            // the server asks for a short pause between saves
  if (gap > 0) await wait(gap);
  try {
    const { status, data } = await call('POST', { id: p.id, name: p.name, level, seeds: run.seeds, jars: run.jars, time: run.time, medal: run.medal || 1 });
    if (status === 200 && data && data.ok) { p.pub = data.pub; savePlayer(); cache = null; online = true; return data; }
    if (status >= 400 && status < 500) { online = true; return null; }
  } catch (e) { /* offline or no function */ } finally { lastPost = Date.now(); }
  online = false;
  return null;
}
// saves go out one at a time, in order
function post(level, run) {
  const job = queue.then(() => sendRun(level, run));
  queue = job.catch(() => null);
  return job;
}

// Send a finished run. Resolves with the server's answer ({ score, rank, count, overall, ... }) or null.
export function submitRun(level, run) { return post(level, run); }

// Top 10 for 'overall' and each world, plus the player's own rows. null when it can't be reached.
export async function fetchBoards(force = false) {
  if (renaming) await renaming;                           // a name change is on its way: show the board after it lands
  if (!force && cache && Date.now() - cacheAt < 15000) return cache;
  try {
    const p = getPlayer();
    const { status, data } = await call('GET', null, p.pub ? `?pub=${encodeURIComponent(p.pub)}` : '');
    if (status === 200 && data && data.ok && data.boards) { cache = data; cacheAt = Date.now(); online = true; return data; }
  } catch (e) { /* offline or no function */ }
  online = false;
  return null;
}

// Push runs made while offline (or before a name was set) that beat what the server has.
export async function syncRuns(data) {
  const p = getPlayer();
  if (!p.name || !data) return false;
  let sent = false;
  for (const id of WORLD_IDS) {
    const mine = p.runs[id], theirs = data.boards[id] && data.boards[id].me;
    if (mine && (!theirs || scoreFor(id, mine) > theirs.score)) { if (await post(id, mine)) sent = true; else break; }
  }
  return sent;
}
// a new name reaches the board by re-sending one stored run (the server keeps the best, updates the name)
async function renameOnline() {
  const p = getPlayer(), id = WORLD_IDS.find((w) => p.runs[w]);
  if (id && p.pub) { try { await post(id, p.runs[id]); } catch (e) { /* stays local */ } }
}

// The same shape as the server's answer, built only from this device's runs.
export function localBoards() {
  const p = getPlayer(), name = p.name || 'You', boards = {};
  let score = 0, seeds = 0, worlds = 0;
  for (const id of WORLD_IDS) {
    const r = p.runs[id];
    const row = r ? { pub: 'local', name, score: scoreFor(id, r), seeds: r.seeds, jars: r.jars, time: r.time, medal: r.medal, rank: 1 } : null;
    boards[id] = { top: row ? [row] : [], count: row ? 1 : 0, me: row };
    if (r) { score += row.score; seeds += r.seeds; worlds++; }
  }
  const all = worlds ? { pub: 'local', name, score, seeds, worlds, rank: 1 } : null;
  boards.overall = { top: all ? [all] : [], count: all ? 1 : 0, me: all };
  return { ok: true, boards, players: worlds ? 1 : 0, offline: true };
}
