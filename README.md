# Lantern Drift — Night Market Kart GP

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Auliahanna/lantern-drift/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Auliahanna/lantern-drift/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original top-down kart racer set at a lantern-lit night market, entered in
[make.fun's best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

**The hook: DRIFT = BOOST.** Hold SHIFT while steering through a corner to
drift — sparks fly and the flame meter fills. Release SHIFT to fire the boost.
The longer the drift, the bigger the flame.

## Race

- 8 karts on the grid, 3 laps, live standings, lap counter and race timer
- Item boxes: 🌶 chili instant boost, 🏮 lantern shield, 🛢 oil-puddle trap
- AI rivals that drift corners, use items and fight for the racing line
- Off-road slowdown, wrong-way warning, countdown start, finish standings
- Market stalls and a lantern arch over the start/finish line

## Controls

- Drive: WASD or arrow keys
- Drift: hold SHIFT + steer, release to boost
- Item: SPACE (or click the item box)
- Start / race again: ENTER or click the button

## Run it

Serve `game/` with any static HTTP server and open `index.html` — no build
step, no network requests. `main.ts` (Node 22+) packages `game/` and
`screenshots/` into `/output` with `dossier.json` for the make.fun grader.
