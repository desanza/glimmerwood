// "Can this part be skipped by gliding?"  node glide.mjs <startTileX> <feetRow> [sprint]
// Stands the player on the ground there, runs right off the edge with a full jump at the last moment, then glides to the end.
import { makeWorld, T } from './world.mjs';
const [x0, row, sprint] = [+process.argv[2], +process.argv[3], process.argv[4] === 'sprint'];
for (const lead of [2, 6, 10]) {
  const W = makeWorld('groove'), p = W.p, L = W.level;
  p.x = x0 * T; p.y = row * T; p.vx = 0; p.vy = 0;
  let f = 0, jumped = -1, minRow = 99, trail = [];
  for (; f < 1500; f++) {
    const cur = { right: true, sprint };
    if (jumped < 0 && p.onGround && f > 20 && !L.groundAt(p.x + lead, p.y)) jumped = f;
    if (jumped >= 0 && f - jumped < 34) cur.jump = true;
    else if (jumped >= 0 && f - jumped > 35) cur.jump = true;      // glide: press again and hold
    W.step(cur);
    minRow = Math.min(minRow, p.y / T);
    if (jumped >= 0 && f % 30 === 0) trail.push(`${(p.x / T).toFixed(0)},${(p.y / T).toFixed(1)}`);
    if (W.fell || (jumped >= 0 && f - jumped > 40 && p.onGround)) break;
  }
  console.log(`jump at edge+${lead}px${sprint ? ' (sprint)' : ''}: ${W.fell ? 'FELL into the pit' : 'landed'} at tile ${(p.x / T).toFixed(1)}, row ${(p.y / T).toFixed(1)}; highest row ${minRow.toFixed(1)}; path ${trail.join(' ')}`);
}
