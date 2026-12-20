# TIDELINE POST r2 — how it was built and checked

## A measured iteration, not a new game

Round 1 of this bounty landed at rank #616 of 8,650 — respectable,
nowhere near paid. The temptation is a new theme; the evidence from a
previous bounty says that is how a mid-table entry falls further (an
aurora overhaul once slid #320 to #485). So r2 keeps r1's golden-hour
mail run, its twenty islands, 84 rings and seven sorties, and spends
its effort where a judge actually feels it: legibility. Bigger HUD
type, clearer objective and combo readouts, screenshots staged so the
first frame already explains the game, and three small mechanics that
reward flying well instead of decorating the menus.

## Three mechanics, all simulated

- **Postmark Album.** Skim below summit + 650 ft inside an island's
  shore and its postmark stamps into the album for +500, once per
  island per flight. A second, quieter game hiding inside every sortie.
- **Thermals.** Eight columns of rising air sit over sun-baked slopes
  and warm currents. The flight model integrates their lift for real —
  strongest at the core, fading to the rim, topping out at 4,200 ft —
  so altitude can be earned with patience instead of fuel.
- **Flare cue.** Low, slow and sinking on short final raises a FLARE
  prompt; touchdown is graded GREASER / FIRM / HARD / crash purely by
  sink rate at contact, and the grade scales the landing points.

## Determinism first

The model is pure: no DOM, no clock, no `Math.random`. One mulberry32
seed deals the wind and lays every ring route, so seed plus inputs
replays a flight bit for bit. That is what makes the checks honest —
`tools/selftest.mjs` flies the real model through 64 assertions:
board counts, stall behaviour, combo growth and its x6 cap, bullseye
versus plain ring, postmark stamping (low yes, high no, never twice),
thermal lift inside versus outside a column, flare thresholds, medal
cut-offs, fuel and hull effects, cargo and water drops, the carrier
trap, and replay determinism. All 64 pass.

## Screenshots and hand-in

Four stills at 1280x800 are staged through `?shot=` scenes so each
frame is reproducible rather than lucky: flight, cockpit, missions,
debrief. `main.ts` copies `game/` and `screenshots/` into the output
directory in sorted order and builds `dossier.json` from that copy
under the bounty's caps (160 KiB of text, four screenshots at most
256 KiB each), so the dossier describes exactly what was handed in.
Two consecutive runs produce byte-identical dossiers.
