# vela-reach

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/wangdechi/vela-reach/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/wangdechi/vela-reach/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game that plays offline in a desktop browser from static files. Pilot the survey ship **ISV Kestrel** across the Vela Reach star system: survey all 10 sites, harvest **150 Helium-3**, and bring it home to Kestrel Anchorage.

**Round 2 — Deep Survey update:** two new sites (Aurelia, a golden banded desert world rich in He-3, and the lost science vessel SS Halcyon), ship refits bought at the Anchorage (ion engines, ablative plating, aux fuel tanks), drifting distress beacons to recover, and a visual overhaul — banded and cratered planets with night sides and atmosphere glow, a corona-rayed sun, nebulae and distant galaxies, engine trails and a richer HUD.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser (or open `game/index.html` directly).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>

## How to play

- **WASD / arrow keys** — thrust (the ship has real inertia; Space brakes)
- **Click a planet, station or site** — autopilot flies there and holds off
- **E** (or the SCAN button) — survey a site in range (3 s channel)
- **F** (or hold the HARVEST button) — mine resources in range
- **P** — pause · **M** — mute · **Enter** — launch / restart

## The expedition

| Site | What it holds |
| --- | --- |
| Cinder | Titanium from lava fields |
| Thalassa | Xenocrystals in a world ocean |
| Ferrum | Titanium in rust-red canyons |
| Zephyria | Helium-3 in a ringed giant's clouds |
| Myrrh | Xenocrystals in jungle continents |
| Glacies | Helium-3 venting from ice cracks |
| SS Meridian | A century-old derelict's intact logs |
| Aurelia | Helium-3 in golden desert dunes |
| SS Halcyon | A lost science vessel's warm databanks |
| The Whisper | A signal that answers in your own voice |

Dock at **Kestrel Anchorage** to refuel and repair (repairs cost titanium) — and to **refit the ship**: ion engines (+45 top speed), ablative plating (+25 max hull) and aux fuel tanks (+25 max fuel), each up to Mk II, bought with harvested resources. Answer **distress beacons** drifting in the Reach for data and their stories.
Watch for **solar flares** from Vela Prime and mind the **asteroid belt** —
both will eat your hull. Run out of fuel far from home and the expedition
is over.

## Screenshots

`shots.json` lists the four staged scenes; each one is produced by playing
the real rules forward with the autopilot (`?shot=start|play|survey|end`,
seed 7), so every frame is a genuine game state.

## Files

- `game/index.html`, `game/style.css` — page and HUD
- `game/src/config.js` — tuning, palette, the star system
- `game/src/world.js` — simulation: flight, survey, harvest, docking, flares
- `game/src/render.js` — canvas drawing: starfield, planets, ship, minimap
- `game/src/hud.js` — DOM HUD: resources, objectives, ship's log
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, synth sound
- `game/src/shots.js`, `game/src/main.js` — screenshot scenes, game loop
- `main.ts` — the entry program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — vendored, unchanged

All art is drawn in code, all sound is synthesised with WebAudio, all names
are original. No network requests, no libraries, no assets.
