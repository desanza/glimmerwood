# Glimmerwood: Zip's Sky Adventure

A colourful 2D platformer that runs in the browser. Zip, a flying squirrel in aviator goggles,
runs, bounces, glides and wall-jumps across floating sky ruins, collects golden acorns and frees
critters trapped in jars.

**Play:** open the Netlify link (works on desktop and on phones in landscape).

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Run | ← → or A D | stick / d-pad |
| Sprint | Shift (hold) | bumpers / triggers |
| Jump | Space, Z or K | A |
| Glide | press jump again in the air and **hold** | A |
| Wall-jump | jump into a wall, then jump again | A |
| Punch | X, J or C (hold ↑ to punch upward) | X / B |
| Ground pound | hold ↓ + punch in the air | |
| Pause | Esc or P | Start |

On phones the game shows on-screen buttons.

## How it's made

- [Phaser 3](https://phaser.io) (MIT) for rendering, with hand-written platformer physics:
  acceleration curves, coyote time, jump buffering, variable jump height, glide, wall-slide and
  corner correction.
- **All art is drawn in code** (Canvas 2D) at start-up: the character rig, monsters, terrain,
  the parallax sky with castles, waterfalls and airships. No image files.
- **All sound and music are synthesised in code** with the Web Audio API.
- Fonts: Lilita One and Fredoka (SIL Open Font License, see `assets/fonts/LICENSES.txt`).

Built in one day with [Claude](https://claude.ai).

## Run locally

Any static file server works, for example:

```sh
python3 -m http.server 8000
```

then open http://localhost:8000.
