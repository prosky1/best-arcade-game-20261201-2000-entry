# GRAVWELL — ride the pull, don't feed it

[![make.fun best arcade game bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![make.fun rank](https://make.fun/badge/best-arcade-game-20261201-2000/prosky1/best-arcade-game-20261201-2000-entry/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![make.fun reward](https://make.fun/badge/best-arcade-game-20261201-2000/prosky1/best-arcade-game-20261201-2000-entry/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

A 2D arcade arena for desktop Chrome, built for make.fun's **best arcade game** bounty. One rule:
**the well pulls everything.** Your ship, every enemy and every pickup are dragged toward the
hot amber core at the centre of the arena. Thrust against the pull, shoot what it drags in, and
when the well **surges** the pull multiplies while kills inside the amber ring pay **×5** and build
a combo. Riding the surge is where the points are; feeding it is where the hulls go.

## Play

Open `game/index.html` from any static HTTP server (no build step). For example:

```sh
node serve.ts          # http://localhost:8080
```

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Thrust (the well never stops pulling) |
| Mouse | Aim |
| Click / `Space` | Fire |
| `Shift` | Short dash |
| `P` / `Esc` | Pause |
| `R` | Instant restart |
| `M` | Mute |

Score is at the top centre, the wave at the top left, three hulls at the top right and the surge
meter along the bottom. Enemies escalate from chasers and orbiters to splitters and, every fifth
wave, a dreadnought that resists the pull. Shield cells and rapid cores drift toward the well like
everything else — take them before the well does. The game-over card gives the final score, waves
survived, kills, best, grade and the cause of loss.

## Source layout

```
game/index.html                 the page (canvas + module script, no network)
game/src/config.js              arena, pull, ship, wave, scoring and palette constants
game/src/random.js              seeded RNG and number formatting
game/src/gravity-well.js        the pull field, accretion ring and surge corona
game/src/arena-backdrop.js      indigo starfield, arena frame and camera shake
game/src/player-ship.js         thrust, aim, fire, dash, trail and ship art
game/src/enemy-waves.js         chaser/orbiter/splitter/dreadnought AI and wave plans
game/src/surge-system.js        surge timer, ×5 ring multiplier, combo
game/src/pickups.js             shield cells and rapid cores, drifting inward
game/src/hud-and-score.js       HUD, title, pause, game-over card, grades, popups
game/src/sound-effects.js       WebAudio blips and engine hum (no audio files)
game/src/screenshot-scenes.js   the four ?shot= staging scenes
game/src/arena-world.js         fixed-step simulation, collisions, events, drawing
game/src/main.js                boot, input, screens and the frame loop
```

The staged scenes are reached with `?shot=surge|start|play|end&seed=7`; each one sets
`window.__shotReady` once it has painted, which is what the screenshot tool waits for.

Screenshots in `screenshots/` are real renders of these scenes at `?shot=surge|start|play|end&seed=7`
(see `shots.json`); nothing is edited.

## Build the hand-in

`main.ts` copies `game/` and `screenshots/` into the output directory and writes `dossier.json`
with the kit's vendored `buildDossier`. It needs Node 22.18 or later and nothing installed.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`vendor/makefun-game.ts` is the kit's copy, unchanged. Licensed under the MIT license in
[LICENSE](LICENSE).
