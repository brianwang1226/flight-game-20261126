# Copper Canyon Air Run

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/competitions/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/brianwang1226/flight-game-20261126/rank.svg)](https://make.fun/competitions/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/brianwang1226/flight-game-20261126/reward.svg)](https://make.fun/competitions/best-flight-game-20261126-0057)

An original flight game for the make.fun "Make the best flight game" bounty. Fly a bush plane down a canyon valley, thread 8 gold rings over the river, watch your fuel, and bring her home to the far airstrip.

## Play

Serve `game/` with any static server and open `game/index.html` in desktop Chrome. No network requests, no downloads — everything is drawn in code.

- **Arrow keys**: pitch and bank · **W / S**: throttle · **mouse**: steers too
- **Space**: airbrake · **C**: chase / cockpit camera · **P**: pause · **R**: restart
- **Enter / click**: start flying

Chase view shows the aircraft over recognisable canyon terrain with a runway or a gold ring ahead; cockpit view lights the panel (attitude, altimeter, airspeed, compass, fuel) under a HUD showing altitude, speed and heading. Rings score 100 points each; a landing on the far strip after all 8 rings finishes the mission, with bonuses for time, fuel left and a perfect touchdown.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `game/` — the playable game as static files (`index.html` + `src/*.js`, no libraries)
- `game/src/` — `config.js` tuning, `random.js` seeded RNG, `world.js` canyon terrain, `flight.js` flight model, `render.js` 3D projector + cockpit + HUD, `input.js` keyboard/mouse, `audio.js` synthesised sound, `shots.js` staged screenshot scenes, `main.js` loop
- `screenshots/` — 4 real renders of the game's own code (`?shot=start|play|cockpit|end`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `shots.json` — the four screenshot scenes

## License

MIT — see `LICENSE`.
