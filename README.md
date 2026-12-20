# Tideline Post — Golden-Hour Island Mail

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/17T-ProGimank/makefun-best-flight-game-20261220/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/17T-ProGimank/makefun-best-flight-game-20261220/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/c/best-flight-game-20261220-1200).
Referral code: `m4psg5rh` — https://make.fun/r/m4psg5rh

You fly the evening mail across a golden-hour archipelago: **20 named islands**,
**84 rings** threaded over **7 sorties** plus free flight, 4 airfields and the
carrier **CSV Tideline**. Dawn ring runs, cargo and water drops, a storm rescue,
night mail through lit rings, a canyon landing and a carrier trap — each with a
par time, combo multiplier and S/A/B/C medal.

Round 2 adds the **Postmark Album**: skim low past an island post office to stamp
its postmark into your album (all 20 to collect), ride visible **thermal columns**
for real lift, and mind the **FLARE** cue — touchdowns are graded GREASER / FIRM /
HARD. Chase and cockpit views (lit gauges, attitude ball, warning lamps), a
decluttered HUD with altitude/airspeed/heading, a chart, WebAudio engine/wind/
chimes, and a debrief with flight-recorder graph, score breakdown and album.

## Play

Static files, no build step, no network. Serve the game folder:

```sh
node serve.ts        # then open http://localhost:8080
```

Controls: W/S or ↑/↓ climb/descend · A/D or ←/→ bank · Shift/Ctrl throttle ·
Space drop · G gear · C camera · H help · P pause · M mute · R restart ·
mouse drag steers, wheel is throttle. Mission board: ↑/↓ + Enter.

## Verify

```sh
node tools/selftest.mjs   # 64 model checks: stall, combo, postmarks, thermals, flare, medals, determinism
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in dry run (dossier.json)
```

Screenshots are deterministic renders of the game itself:
`?shot=flight|cockpit|missions|debrief&seed=1` (see `shots.json`).

MIT licensed. Original art, names and sounds; no external assets.
