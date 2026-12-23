# Lantern Drift — Night Market Kart GP

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Auliahanna/lantern-drift/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Auliahanna/lantern-drift/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer set at a lantern-lit night market, entered in
[make.fun's best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
A follow camera keeps the karts big and readable, with a minimap showing
the whole circuit.

**The hook: DRIFT = BOOST.** Hold SHIFT while steering through a corner to
drift — sparks change colour as the charge builds through its tiers.
Release SHIFT to fire the boost flames. The longer the drift, the bigger
the flame.

## Race

- 8 colour-coded karts on a staggered grid, countdown start, 3 laps,
  live standings tower, lap counter, race timer and speedometer
- Item boxes with comeback-weighted odds: chili boost, lantern shield
  (blocks one hit), oil slick trap that spins a kart exactly once
- A signposted lantern-lit shortcut alley cutting one bend — narrower
  and faster if you keep it clean
- AI rivals that take racing lines, drift corners, use items and
  rubber-band gently so comebacks happen both ways
- Off-track slowdown, wrong-way warning, podium results screen with
  full standings and times
- Market stalls with striped awnings, lantern strings and a start
  gantry signboard over the checkered start/finish line

## Controls

- Drive: WASD or arrow keys
- Drift: hold SHIFT + steer, release to boost
- Item: SPACE (or click the item slot)
- Start / race again: ENTER or click the button

## Source layout

Plain scripts under `game/src/`, one job each, no libraries and no
network requests:

- `track.js` — circuit spline, shortcut alley, pre-rendered scenery
- `karts.js` — kart state, physics, drift/boost, rival AI
- `items.js` — item boxes, chili/shield/oil effects
- `render.js` — follow camera and world drawing
- `hud.js` — standings, minimap, item slot, menu, countdown, podium
- `main.js` — state machine, input, camera, sound, demo states

## Run it

Serve `game/` with any static HTTP server and open `index.html` — no build
step, no network requests. `main.ts` (Node 22+) packages `game/` and
`screenshots/` into `/output` with `dossier.json` for the make.fun grader.
