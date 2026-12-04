# MOYA: The Wild Between

A fantasy platformer that runs in the browser. Moya, a small guardian with a leaf crest, a green
cape and a glowing crystal on her chest, runs, bounces, glides and wall-jumps across floating ruins,
gathers the lost seeds, frees critters trapped in jars, picks up a blade and a crossbow, and fights
skeletons all the way to the Bone Captain.

**Play it: https://glimmerwood-zip.netlify.app** (desktop, or a phone held sideways)

![MOYA: The Wild Between](og-image.jpg)

## Worlds

1. **The Floating Wilds**: learn Moya's moves: bounce pads, gliding, wall-jumps, punching, a ground pound and three hidden critter jars.
2. **The Forgotten Canopy**: a climb through a lantern-lit canopy at night.
3. **The Hollow Kingdom**: the giant Gobbler King chases Moya through crumbling sunset ruins while the screen scrolls on its own.
4. **The Sunken Coast**: an underwater swim through drowned temples: hold jump to rise, let go to sink, dodge urchins and jellyfish, punch through a cracked wall.
5. **The Bone Vaults**: a dark dungeon lit by lanterns: take up a blade and a crossbow against the skeleton guard, climb the shaft, and beat the Bone Captain to open the gate.

The start-up menu has world select, settings (music and sound volume, graphics quality, fullscreen,
mute, player name, controls), a shared leaderboard and a quit dialog.

## Leaderboard

Everyone who plays on the live site shares one leaderboard: an overall ranking and one board per
world, top 10 each, with your own row highlighted.

- **Score per world** = seeds × 10 + critters × 150 + 4 for every second under the world's par time
  + a medal bonus (bronze 100, silver 250, gold 500). The overall ranking adds up each player's best
  score in every world.
- **What is stored**: the name you type (up to 16 characters) and your best result per world (score,
  seeds, critters, time, medal). Nothing else: no email, no account, no tracking. Your browser makes a
  random id so your results stay yours; the server keeps only a hash of it.
- **Where**: one small JSON document in [Netlify Blobs](https://docs.netlify.com/blobs/overview/)
  (store `moya-scores`) on the game's own Netlify site, read and written by a single function,
  `netlify/functions/scores.mjs`, served at `/api/scores`. It checks every result (known worlds only,
  numbers clamped, score worked out again on the server) and keeps at most 500 players.
- **On your device**: name, id and best runs are kept in `localStorage` (`moya-player-v1`). With no
  connection, or on a plain static server, the game still works and the leaderboard shows your own
  scores with an "offline" note; they are sent the next time the board is opened online.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Run | ← → or A D | stick / d-pad |
| Sprint | Shift (hold) | bumpers / triggers |
| Jump | Space, ↑, W, Z or K | A |
| Glide | press jump again in the air and **hold** | A |
| Wall-jump | jump into a wall, then jump again | A |
| Attack | X, J or C (hold ↑ to strike upward) | X / B |
| Dash | V, E or I: a short burst that passes through monsters and danger (once per jump in the air) | Y |
| Ground pound | hold ↓ + punch in the air | |
| Swim (world 4) | hold jump to rise, let go to sink, ← → to steer | A, stick |
| Pause | Esc or P | Start |
| Fullscreen | F | |

On phones the game shows on-screen buttons.

**Weapons and monsters.** Moya starts with her fists. A **blade** hits twice as hard and sweeps a wide
arc; a **crossbow** shoots bolts (15 per pickup) and then she goes back to the blade. Skeletons take
two or three hits, stagger when struck and chase you across open floor; the Bone Captain leaps, and
the ground shakes where he lands. **Bone Mages** stand back and throw bolts that you can jump, dash
through or burst with a hit. Every defeated monster bursts into colour and drops a seed, and quick
hits and pickups in a row build a **combo** that pays bonus seeds.

**Levels in parts.** Each world is split into named parts ("PART 2 OF 5" shows as you reach one) and
has its own objective, shown under the opening tip.

## How it's made

- [Phaser 3](https://phaser.io) (MIT) for rendering, with hand-written platformer physics:
  acceleration curves, coyote time, jump buffering, variable jump height, glide, wall-slide and
  corner correction.
- **3D rendered into a 2D game.** Everything you see in a level is a 3D model lit with
  [three.js](https://threejs.org) (MIT) and rendered into the sprites and layers the 2D game scrolls
  ("pre-rendered 3D"). Moya is a rigged, animated character that is posed and re-rendered every frame
  (run, jump, punch, blade and crossbow animations, with the upper and lower body blended separately).
- **Free models (CC0, public domain) by [Kay Lousberg](https://www.kaylousberg.com) (KayKit):** the
  hero (the "Rogue Hooded" model, dressed by the game as Moya: leaf crest and ears, a brighter cape,
  an orange tunic and a glowing crystal are added in code), the skeletons, and 36 scenery props
  (trees, rocks, barrels, crates, lantern posts, gravestones, a mausoleum...). See
  `assets/models/LICENSES.txt`. The character files were slimmed for the web.
- **The start-up screen** is the project's own concept painting (`assets/img/menu.webp`), with the
  buttons painted into it made live and light, sparks and leaves moving over it.
- **Free photographs (CC0, public domain) from [Poly Haven](https://polyhaven.com):** three sky
  panoramas (sunset, moonrise and dusk) behind worlds 1 to 3, and rock, stone-wall, forest-floor,
  plank and bark surfaces (with their normal maps) on the ground, masonry, platforms and trees. Each
  is tinted with its world's own colours. Authors and sources are in `assets/textures/LICENSES.txt`.
- **Made in code:** the shapes of the ground and platforms (carved stone, layered rock, moss, grass,
  vines), the floating islands, the other monsters, pickups, weapons, the stone logo and the
  carved-wood UI.
- **Music: nine free recordings (CC0, public domain)** from OpenGameArt.org by Juhani Junkala,
  Joth, Emma_MA, Cleyton Kauffman and cynicmusic: a theme for the menus, one for each world, and
  tenser tracks that take over in the hard stretches and boss fight. See `assets/music/LICENSES.txt`.
  **Sound effects are synthesised in code** with the Web Audio API (and the music falls back to
  synthesised songs if a file cannot load).
- Fonts: Lilita One, Bree Serif, Nunito and Fredoka (SIL Open Font License, see `assets/fonts/LICENSES.txt`).

Built in one day with [Claude](https://claude.ai).

## Run locally

Any static file server works, for example:

```sh
python3 -m http.server 8000
```

then open http://localhost:8000. The leaderboard is offline in that mode. To run it with the
leaderboard function, use the Netlify CLI:

```sh
npm install
npx netlify dev --offline
```

## Deploy

```sh
npm install        # once: the leaderboard function needs @netlify/blobs to be bundled
npx netlify deploy --prod --no-build --dir . --site glimmerwood-zip
```
