# GRAVITAS — a physics sandbox

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/h05meigames/gravitas-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/h05meigames/gravitas-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game built for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) — $100 in USDC, 50 paid places. Enter through my referral link: https://make.fun/r/0ene8b3q

## Play it

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server, e.g. `node serve.ts` → http://localhost:8080). No network requests,
no build step, no libraries — the physics engine is hand-rolled.

## The game

Build with a toolbar of parts — **beams, blocks, balls, wheels, ropes and a
wrecking ball** — on a hand-written rigid-body engine (gravity, SAT
collisions, impulse + friction, distance joints that strain and snap).
Drag to span a beam between two points and it pins itself to whatever it
touches; ropes only pull when taut; the wrecking ball hangs from a crane
line and swings.

Three challenges beyond free play, each with a score:

- **Tower** — build a tower that reaches the gold line at the top.
- **Knockdown** — knock every starred crate off its platform.
- **Bridge** — span the gap in the cliffs, then press DRIVE and get the
  rover across.

Plus: pause (Space), gravity presets Moon / Earth / Jupiter (G), reset (R),
clear (C), grab-and-throw any body with the Grab tool, and a best score
saved locally.

## How it is built

- `game/src/physics.js` — the engine: bodies, SAT collision, joints.
- `game/src/world.js` — terrain, spawning, challenges and scoring.
- `game/src/render.js` — canvas drawing: materials, stress, toolbar, HUD.
- `game/src/input.js` — mouse + keyboard, ghost previews, toolbar hits.
- `game/src/shots.js` — the four staged screenshot scenes.
- `game/src/main.js` — boot and the fixed-step loop.
- `game/src/config.js`, `game/src/random.js` — constants and seeded RNG.
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `/output/dossier.json`.

## License

MIT — see `LICENSE`.
