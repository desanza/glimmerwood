# Level check for world 2 (The Forgotten Canopy)

A small Node script that plays the main path of the level with the game's real player and level
code (no browser). Moving platforms, crumbling stones, bounce pads, breakable blocks and thorns
behave as in the game. Monsters are not included.

For every jump it tries a set of simple plans (how long jump is held, how long right is held,
glide or not) and takes one that lands. It also prints how many of the plans worked, as a rough
measure of how forgiving each jump is. It never uses sprint or the ground pound.

    node tools/levelcheck/walk.mjs groove            # the whole level, start to gate
    FROM=199 node tools/levelcheck/walk.mjs groove   # start from the checkpoint at tile 199
    FROM=62 WAIT=200 node tools/levelcheck/walk.mjs groove   # same, with the platforms at another point of their cycle
    node tools/levelcheck/glide.mjs 222 11           # can the stair be skipped by gliding from the cliff?

`last-run.txt` is the output of the last full run. If the level layout changes, update the list of
legs at the top of `walk.mjs` to match.
