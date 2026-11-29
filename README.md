# GRAVITAS — Physics Sandbox

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/h05meigames/gravitas-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/h05meigames/gravitas-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox that runs in a desktop browser from static files — no network, no build step. Build with beams, blocks, balls, wheels and ropes, swing the crane's wrecking ball, and take on three scored challenges.

Bounty: https://make.fun/bounty/best-physics-sandbox-game-20261129-0300 — Referral: https://make.fun/r/0ene8b3q

## Play

```sh
node serve.ts
# open http://localhost:8080
```

## Tools

- **Beam (1)** — drag from one point to another; both ends pin to whatever they touch (terrain, bodies, or a fixed point).
- **Block (2) / Ball (3) / Wheel (4)** — click to drop a part.
- **Rope (5)** — click two anchor points; a rope only pulls when it goes taut, and snaps under too much tension.
- **Grab (6)** — pick up any body and throw it. Grab the wrecking ball and swing it into your tower.

## Challenges

- **Tower** — stack parts past the gold line and hold them there.
- **Knockdown** — knock every star crate off the high platform.
- **Bridge** — span the gap with beams, press **DRIVE (D)**, and carry the rover to the far cliff.

## Keys

Space pause · G cycle gravity (Moon / Earth / Jupiter) · R reset · C clear built parts · D drive the rover · 1–6 tools. Best scores save locally.

## Engine

Hand-rolled in `game/src/physics.js`: gravity, SAT collision between circles and boxes, impulses with friction and restitution, and position-based pin and rope joints that can break under tension. No physics library is used.
