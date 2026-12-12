# Emberwick Lantern

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/akbarsahid664-ctrl/emberwick-lantern-maze/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/akbarsahid664-ctrl/emberwick-lantern-maze/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

A dusk maze game for the [make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200)
([competition page](https://make.fun/c/best-maze-game-20261212-1200)).
You are the lantern keeper of Emberwick: cross the hedge maze, gather every
ember shard to unlock the glowing gate, and mind the thorns — they cost time.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```sh
node serve.ts   # http://localhost:8080/
```

- **WASD / arrow keys** to walk, **click a corridor** to walk there.
- **F** flare — reveals a wide ring and inks it onto the parchment map.
- **C** chalk — mark a dead end (right-click marks the map too).
- Find the **vine shears** to cut vine gates and open shortcuts.
- **Thorn patches** add +5 seconds. Every run is timed and step-counted.
- Five levels, from Hedge Gate to the Emberwick Heart: bigger mazes, more
  shards, more thorns, more vine gates.

The parchment map starts blank and fills in wherever your lantern has been.
The gate's glow is always visible — the question is what the detour costs.

## Layout

- `game/` — the static game (no build step, no network requests).
  - `game/src/maze.js` — generation and pathfinding
  - `game/src/state.js` — levels, run clock, tools, scoring
  - `game/src/render.js` — the dusk board and lantern keeper
  - `game/src/minimap.js` — the parchment map that fills as you go
  - `game/src/input.js`, `game/src/audio.js`, `game/src/shots.js`, `game/src/main.js`
- `screenshots/` — real renders of the game (`?shot=cover|map|win|deep&seed=7`).
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  and writes `dossier.json` via `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
