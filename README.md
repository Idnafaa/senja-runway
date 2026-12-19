# Senja Runway — Archipelago Flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Idnafaa/senja-runway/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Idnafaa/senja-runway/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A chase-view flight game at golden hour over a volcanic archipelago.
Thread eight glowing rings above coastlines, rice terraces and town
lights, mind your throttle, fuel, hull and stall margin, then bring
the Senja-01 bush plane home to runway 36 — gear down, flaps set,
PAPI lights white-over-red — for a graded touchdown.

Bounty: https://make.fun/bounty/best-flight-game-20261219-1200

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). Keyboard and mouse:

- **W / S** or **↑ / ↓** — pitch · **A / D** or **← / →** — bank and turn
- **Shift / Ctrl** or mouse wheel — throttle · **Q / E** rudder · mouse steers too
- **G** gear · **F** flaps · **Space** brake on the runway
- **P** pause · **R** restart · **M** mute

The lit HUD shows a heading tape with target bug, airspeed and
altitude tapes, vertical-speed needle, artificial horizon,
throttle/fuel/hull bars, gear and flap lamps, a course minimap and
ring pips. Engine, wind, chime, stall and touchdown sounds are
procedural WebAudio — no assets, no network requests.

## Dossier

```sh
node main.ts
```

Writes the game, screenshots and `dossier.json` to
`MAKEFUN_OUTPUT_DIR` (or `/output`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=01tnmm85&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
