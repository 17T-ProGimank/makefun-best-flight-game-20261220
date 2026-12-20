# Methodology — TIDELINE POST

Design: a measured iteration on the proven island mail/rescue formula —
quantified world (20 islands, 84 rings, 7 sorties, 4 airfields + carrier),
bright golden-hour readability, a huge focal aircraft, dense HUD with big
ALT/SPD/HDG numerals, and a feature-list title. No theme overhaul.

Architecture: pseudo-3D canvas. World points (x east, z north, altitude ft)
project through one shared camera for chase and cockpit views. Islands are
deterministic seeded coastline blobs drawn as layered contour polygons
(sand → slopes → peak) with trees, port buildings and lighthouses. Rings,
runways and the carrier deck are projected geometry, so screenshots are
honest renders of the same code the player flies.

Flight model is a pure module (`flight-model.js`): bank-to-turn, pitch/speed
energy trade, stall, fuel burn, wind drift, graded touchdowns and carrier
trap quality. `tools/selftest.mjs` flies it headlessly (40+ assertions on
counts, stall, fuel, landing grades, drops, combo and medals).

Screenshots use `?shot=flight|cockpit|missions|debrief` staging: real game
states frozen mid-action (ring ahead in chase view, carrier on final from
the cockpit, quantified mission board, medal debrief with recorder graph).

Determinism: seeded RNG for coastlines, props, clouds and whitecaps; the
hand-in (`main.ts`) copies `game/` + `screenshots/` and writes `dossier.json`
via the vendored make.fun library, byte-identical across runs.
