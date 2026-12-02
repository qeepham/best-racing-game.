# Ember Ridge GP

[![Make.fun — Make the best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/qeepham/best-racing-game./rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/qeepham/best-racing-game./reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down arcade circuit racer, built for the [Make the best racing game](https://make.fun/c/best-racing-game-20261202-2000) bounty on [make.fun](https://make.fun).

Three laps against three rivals on two hand-built circuits — Ember Ridge, a twisty mountain loop with a hairpin that punishes late braking, and Harbor Loop, a fast harbour-side sweeper with a chicane. Pick one of three cars (balanced, top speed, or grip), brake early for the corners, and pull the handbrake to drift through them. All art is drawn in code and all sound is synthesised with WebAudio; nothing is loaded from the network.

## Play

Open `game/index.html` in a desktop browser, or serve the folder with any static server (for example `node serve.ts`, then http://localhost:8080).

- **Arrows / WASD** — drive
- **Space** — handbrake (drift)
- **P** — pause · **M** — sound on/off · **R** — restart the race
- **Enter** — start from the menu; click the track and car cards to choose

## Layout

- `game/` — the game, plain static files, no build step
  - `game/src/config.js` — cars, tracks, tuning
  - `game/src/track.js` — circuit geometry, racing line, corner speeds
  - `game/src/physics.js` — the arcade car model (grip, slide, drift)
  - `game/src/ai.js` — rival drivers and the autopilot
  - `game/src/game.js` — race flow: menu, countdown, laps, results
  - `game/src/render.js` — world, cars, HUD, minimap, menus
  - `game/src/particles.js` — tyre smoke, dust, sparks, skid marks
  - `game/src/audio.js` — synthesised engine, skid and countdown sounds
  - `game/src/input.js` — keyboard and mouse
  - `game/src/shots.js` — deterministic staging for screenshots
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes `dossier.json`)
- `screenshots/` — screenshots of the game running
