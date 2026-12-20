[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/17T-ProGimank/makefun-best-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/17T-ProGimank/makefun-best-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# TIDELINE POST

**20 islands, 84 rings, 7 sorties, 4 airfields + carrier deck; chase + cockpit gauges, cargo & fire drops, storm rescue, stall/fuel/hull/wind, combo chains, S/A/B/C medals.**

You fly the mail plane for the Tideline Archipelago: a golden-hour chain of
volcanic, jungle, desert, snowcap, port and atoll islands. Thread gold rings
between peaks, drop mail crates on island targets, drown a volcano fire with
water drops, find a life raft in a storm, fly the night mail into a lamp-lit
runway, grease a canyon landing, and trap aboard the carrier CSV Tideline.

## What's in the game

- **Quantified world** — 20 named islands with layered terrain, towns,
  lighthouses, volcano smoke and shore foam; 6 mail routes totalling
  **84 target rings**; 4 airfields plus a moving-feel carrier deck with
  arrestor wires; animated sea, whitecaps, clouds, sun and distant peaks.
- **7 sorties + free flight** — Dawn Post Run, Cargo for Kestrel, Ember Peak
  Fire Watch, Storm Rescue (gusts + rain), Night Mail, Frostmere Canyon
  Landing, Carrier Trap, and a whole-chart free flight.
- **Two views** — a big chase aircraft with banking wings, prop disc and mail
  pod, and a cockpit with artificial horizon, airspeed, altimeter, vertical
  speed, fuel/hull arcs, throttle quadrant, warning lights and a yoke.
- **Dense HUD** — ALT / SPD / HDG numerals, compass tape, objective banner,
  score + combo chain, par clock, wind arrow, throttle/fuel/hull bars and a
  chart minimap with islands, route, airfields, carrier and next objective.
- **Flight model** — bank-to-turn, pitch/speed trade, stall warning and shake,
  fuel burn, wind drift and storm gusts, hull damage, graded landings
  (smooth / firm / hard / crash), carrier trap quality and respawn.
- **Scoring** — bullseye/clean/graze ring grades, combo chains up to ×8,
  par-time and hull bonuses, S/A/B/C medals kept between sessions, and a
  debrief with flight log, score breakdown and a flight-recorder graph.
- **Sound** — WebAudio engine hum, wind, ring chimes, drop whistle, splash,
  stall buzzer and medal fanfare. No audio files, no network, no assets.

## Controls

| Keys | Action |
| --- | --- |
| ↑/W · ↓/S | Push / pull the nose |
| ←→ / A D | Bank left and right (bank turns you) |
| Shift/E · Ctrl/Q, wheel | Throttle up / down |
| Hold mouse + move | Mouse steering |
| SPACE | Drop cargo / water (gold reticle = aim point) |
| C | Chase ⇄ cockpit view |
| B | Wheel brakes |
| P/Esc · H · M · R | Pause · help · mute · respawn |

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node tools/selftest.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in + dossier.json
```

Static files only: `game/index.html` plus ES modules under `game/src/`,
one clear job per file (world, routes, flight model, missions, renderers,
cockpit/HUD, minimap, screens, audio, input, shot staging).

Built for make.fun — join with referral code m4psg5rh (https://make.fun/r/m4psg5rh).
