[![Make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/Urdemonlord/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/Urdemonlord/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Senja GP — Pelabuhan Senja Grand Prix

A night street-circuit Grand Prix around the fictional harbour town Pelabuhan Senja. Six cars, three laps, one crown. Top-down 2D, desktop browser, no network, keyboard and mouse.

Pick one of three cars (Kancil R-1, Elang GT, Banteng V8 — each with its own top speed, grip and silhouette) and one of three circuits (Pelabuhan Loop, Pasar Senja Street, Tanjung Hairpin). Beat five rival drivers — Rara Kilat, Bimo Tanjung, Sinta Laras, Dewi Ombak, Agus Pelita — over three laps. Corners reward braking early. Boost pads shove you forward, grass slows you down, the wall scrapes you. Clean laps, overtakes and the fastest lap all pay points.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **W / ↑** accelerate · **S / ↓** brake / reverse · **A / D** or **← / →** steer
- **Space** handbrake drift · **P** pause · mouse picks cars, circuits and buttons

## Layout

- `game/index.html` — page shell: HUD bar, circuit canvas, live side panel
- `game/src/config.js` — cars, circuits, drivers, tuning
- `game/src/track.js` — the circuit spline, arc-length lookups, curvature
- `game/src/physics.js` — the car model: grip, drift, walls, boost pads
- `game/src/ai.js` — rival drivers and the rubber band that keeps the field close
- `game/src/race.js` — grid, countdown, laps, positions, timing, points
- `game/src/render.js` — the night harbour, the cars, skid marks, minimap
- `game/src/hud.js` — HUD bar, live standings, menu and results
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised engine, skid and countdown sounds
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and the one loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)

Screenshots are real renders of the game's own code, staged with `?shot=start|race|drift|finish&seed=1` (see `shots.json`). Entry for the [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000) on make.fun.
