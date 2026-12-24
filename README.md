# Lantern Vale — an open world errand

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/acakacak099-creator/openworld-20261224-repo/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/acakacak099-creator/openworld-20261224-repo/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

You are the lantern keeper of a small open world: Emberwick Village, the
Tallow Windmill, the Moth Shrine, Gull Harbour and Lantern Point, strung
along one road across a vale of meadow, pine slopes, standing stones and
sea. Carry five errands from place to place — on foot, or driving the
horse-drawn lantern cart — following the golden beacon and the parchment
map, or leave the road entirely and gather oil jars and lost moths while
the day turns to dusk and the lighthouse beam comes on.

Play: serve `game/` with any static server and open `index.html`.
W A S D walk, Shift run, drag the mouse to look, E climbs onto the cart,
M opens the map, N mutes. No network, no build step, no library.

Hand in: `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` to `out/` and writes `out/dossier.json`.

Source layout: `game/src/world.js` (heightfield, road, landmarks),
`render.js` (third-person canvas renderer), `player.js` (keeper and cart),
`quests.js` (the errand chain), `hud.js` (banner, compass, parchment map),
`audio.js` (synth wind and chimes), `main.js` (loop and screens).
