# MOYA: The Wild Between

A fantasy platformer that runs in the browser. Moya, a small forest guardian with a leafy cape and a
glowing chest crystal, runs, bounces, glides and wall-jumps across floating ruins, gathers the lost
seeds and frees critters trapped in jars.

**Play it: https://glimmerwood-zip.netlify.app** (desktop, or a phone held sideways)

![MOYA: The Wild Between](og-image.jpg)

## Worlds

1. **The Floating Wilds**: learn Moya's moves: bounce pads, gliding, wall-jumps, punching, a ground pound and three hidden critter jars.
2. **The Forgotten Canopy**: a music level. Moya runs automatically in time with the song; jump at the arrows and punch at the stars, on the beat.
3. **The Hollow Kingdom**: the giant Gobbler King chases Moya through crumbling sunset ruins while the screen scrolls on its own.
4. **The Sunken Coast**: an underwater swim through drowned temples: hold jump to rise, let go to sink, dodge urchins and jellyfish, punch through a cracked wall.

The start-up menu has world select, settings (music and sound volume, graphics quality, fullscreen,
mute, controls), a local leaderboard and a quit dialog.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Run | ← → or A D | stick / d-pad |
| Sprint | Shift (hold) | bumpers / triggers |
| Jump | Space, ↑, W, Z or K | A |
| Glide | press jump again in the air and **hold** | A |
| Wall-jump | jump into a wall, then jump again | A |
| Punch | X, J or C (hold ↑ to punch upward) | X / B |
| Ground pound | hold ↓ + punch in the air | |
| Swim (world 4) | hold jump to rise, let go to sink, ← → to steer | A, stick |
| Pause | Esc or P | Start |
| Fullscreen | F | |

On phones the game shows on-screen buttons.

## How it's made

- [Phaser 3](https://phaser.io) (MIT) for rendering, with hand-written platformer physics:
  acceleration curves, coyote time, jump buffering, variable jump height, glide, wall-slide and
  corner correction.
- **All art is made in code** at start-up, with no image or model files. Moya, the monsters, the
  pickups, the ground and platforms, and the floating islands in the background are 3D models built
  from code and lit with [three.js](https://threejs.org) (MIT), then rendered into the sprites and
  layers the 2D game scrolls ("pre-rendered 3D"). Moya herself is posed and re-rendered every frame.
  The sunset menu vista, stone logo and carved-wood UI are painted with Canvas 2D.
- **All sound and music are synthesised in code** with the Web Audio API.
- Fonts: Lilita One, Bree Serif, Nunito and Fredoka (SIL Open Font License, see `assets/fonts/LICENSES.txt`).

Built in one day with [Claude](https://claude.ai).

## Run locally

Any static file server works, for example:

```sh
python3 -m http.server 8000
```

then open http://localhost:8000.
