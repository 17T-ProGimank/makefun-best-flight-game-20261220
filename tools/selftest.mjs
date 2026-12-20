// TIDELINE POST r2 — model selftest.
//
// The flight model is pure: no DOM, no clock, no Math.random. That is a
// promise, and this file is where the promise gets checked. Every check
// below flies the real model — teleporting the plane into a thermal, a
// stall, a ring, a deck — and asserts on the state and events that come
// back. Nothing is mocked and nothing asserts on a copy of the maths;
// if a tuning constant moves, the check that names it should complain.
//
// Run: node tools/selftest.mjs   (exit code 0 only when all 64 pass)

import {
  WORLD, ISLANDS, AIRFIELDS, CARRIER, SORTIES, THERMALS,
  clamp, lerp, wrapAngle, dist2d, mulberry32, fmtInt, headingDeg, compassPoint,
} from '../game/src/config.js';
import {
  STALL_SPEED, ringRouteFor, totalRingCount, groundHeightAt,
  nearestIsland, islandAt, parScoreFor, medalFor, scoreEvent,
  createFlight, finishSortie, stepFlight,
} from '../game/src/flight-model.js';

let passed = 0;
let failed = 0;
const failures = [];

// One check: a name a human can argue with, and a thunk that must hold.
function check(name, fn) {
  try {
    if (fn()) { passed += 1; return; }
    failed += 1; failures.push(`${name}: assertion false`);
  } catch (err) {
    failed += 1; failures.push(`${name}: threw ${err.message}`);
  }
}

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const island = (id) => ISLANDS.find((i) => i.id === id);

// Put a fresh flight's plane exactly where a scenario needs it.
function place(state, patch) {
  Object.assign(state.plane, patch);
  return state;
}
// Fly n fixed steps with the same input.
function fly(state, input, steps, dt = 0.05) {
  let events = [];
  for (let i = 0; i < steps; i += 1) events = stepFlight(state, input, dt);
  return events;
}
// A touchdown: gear as given, sinking at vs, a whisker above the surface.
function touchdown({ sortie = 'dawn', x, y, alt, vs, gear = true }) {
  const s = createFlight(sortie, 7);
  place(s, { x, y, alt, vs, speed: 85, pitch: 0, bank: 0, gear });
  stepFlight(s, {}, 0.05);
  return s;
}

// --- The board: what the sortie list promises ------------------------------

check('archipelago holds exactly 20 islands', () => ISLANDS.length === 20);
check('ring counts across the board total 84', () => totalRingCount() === 84);
check('seven paid sorties on the board',
  () => SORTIES.filter((s) => s.kind !== 'free').length === 7);
check('free flight exists, ringless and worth no par',
  () => SORTIES.some((s) => s.kind === 'free' && s.ringCount === 0)
    && parScoreFor('free') === 0);
check('four airfields, each on its own island',
  () => AIRFIELDS.length === 4
    && new Set(AIRFIELDS.map((a) => a.islandId)).size === 4);
check('carrier deck sits at 70 ft and is longer than wide',
  () => CARRIER.deckAlt === 70 && CARRIER.length > CARRIER.width);
check('eight thermals wait over slopes and sea', () => THERMALS.length === 8);

// --- Shared maths helpers ----------------------------------------------------

check('clamp pins both ends and passes the middle',
  () => clamp(-5, 0, 10) === 0 && clamp(5, 0, 10) === 5 && clamp(50, 0, 10) === 10);
check('lerp hits endpoints and midpoint',
  () => lerp(10, 20, 0) === 10 && lerp(10, 20, 0.5) === 15 && lerp(10, 20, 1) === 20);
check('wrapAngle takes the short way round',
  () => near(wrapAngle(Math.PI * 1.5), -Math.PI / 2)
    && near(wrapAngle(-Math.PI * 1.5), Math.PI / 2)
    && near(wrapAngle(0.3), 0.3));
check('fmtInt groups thousands and keeps the sign',
  () => fmtInt(1234567) === '1,234,567' && fmtInt(-2500) === '-2,500' && fmtInt(84) === '84');
check('headingDeg and compassPoint agree at the cardinals',
  () => headingDeg(0) === 0 && compassPoint(0) === 'N'
    && headingDeg(Math.PI / 2) === 90 && compassPoint(Math.PI / 2) === 'E'
    && compassPoint(Math.PI) === 'S' && compassPoint(-Math.PI / 2) === 'W');
check('mulberry32 replays its stream and stays in [0,1)',
  () => {
    const a = mulberry32(42); const b = mulberry32(42);
    for (let i = 0; i < 50; i += 1) {
      const v = a();
      if (v !== b() || v < 0 || v >= 1) return false;
    }
    return true;
  });

// --- Ring routes -------------------------------------------------------------

check('dawn route threads its 14 rings', () => ringRouteFor('dawn', 3).length === 14);
check('free flight lays no rings', () => ringRouteFor('free', 3).length === 0);
check('same seed lays the identical route',
  () => JSON.stringify(ringRouteFor('night', 99))
    === JSON.stringify(ringRouteFor('night', 99)));
check('every ring is flyable: radius 150, altitude 900..2600, inside the world',
  () => SORTIES.every((s) => ringRouteFor(s, 5).every((r) => r.r === 150
    && r.alt >= 900 && r.alt <= 2600
    && r.x >= 0 && r.x <= WORLD.w && r.y >= 0 && r.y <= WORLD.h)));

// --- Terrain -----------------------------------------------------------------

check('open sea is sea level', () => groundHeightAt(600, 8500) === 0);
check('an island summit rises to its charted height',
  () => near(groundHeightAt(island('port-tideline').x, island('port-tideline').y),
    island('port-tideline').h, 0.001));
check('the carrier deck overrides the sea at 70 ft',
  () => groundHeightAt(CARRIER.x, CARRIER.y) === 70);
check('nearestIsland and islandAt find the island under you',
  () => {
    const gull = island('gullrest');
    return nearestIsland(gull.x, gull.y).island.id === 'gullrest'
      && islandAt(gull.x, gull.y).id === 'gullrest'
      && islandAt(600, 8500) === null;
  });

// --- Par and medals ----------------------------------------------------------

check('dawn par pays 1500 a ring plus 2500',
  () => parScoreFor('dawn') === 14 * 1500 + 2500);
check('medal S starts at 115% of par', () => medalFor(1.15) === 'S' && medalFor(2) === 'S');
check('medal A starts at 90% of par', () => medalFor(0.9) === 'A' && medalFor(1.14) === 'A');
check('medal B starts at 65% of par', () => medalFor(0.65) === 'B' && medalFor(0.89) === 'B');
check('medal C starts at 40% of par', () => medalFor(0.4) === 'C' && medalFor(0.64) === 'C');
check('below 40% there is no medal to pin on', () => medalFor(0.39) === '—' && medalFor(0) === '—');

// --- Flight creation and determinism -----------------------------------------

check('a fresh flight starts airborne, tanked, and unbent',
  () => {
    const s = createFlight('dawn', 1);
    return s.phase === 'flying' && s.plane.alt === 1600 && s.plane.speed === 112
      && s.plane.fuel === 100 && s.plane.hull === 100 && s.combo === 1 && s.score === 0;
  });
check('wind is seeded: same seed, same wind, always a flyable breeze',
  () => {
    const a = createFlight('dawn', 1234); const b = createFlight('dawn', 1234);
    return a.wind.dir === b.wind.dir && a.wind.speed === b.wind.speed
      && a.wind.speed >= 6 && a.wind.speed <= 16;
  });
check('same seed and inputs replay to the identical state',
  () => {
    const script = [{ pitch: 0.4, bank: 0.3 }, { pitch: -0.2, bank: -0.5 }, { pitch: 0, bank: 0.1 }];
    const run = () => {
      const s = createFlight('dawn', 2026);
      for (let i = 0; i < 60; i += 1) stepFlight(s, script[i % 3], 1 / 60);
      return s;
    };
    const a = run(); const b = run();
    return a.plane.x === b.plane.x && a.plane.y === b.plane.y
      && a.plane.alt === b.plane.alt && a.score === b.score && a.time === b.time;
  });
check('a different seed deals a different sky',
  () => {
    const a = createFlight('dawn', 1); const b = createFlight('dawn', 2);
    return a.wind.dir !== b.wind.dir
      || JSON.stringify(a.rings) !== JSON.stringify(b.rings);
  });

// --- Stall -------------------------------------------------------------------

check('below stall speed the wing lets go and says so',
  () => {
    const s = createFlight('free', 4);
    place(s, { speed: STALL_SPEED - 15, throttle: 0, alt: 3000 });
    const events = stepFlight(s, { pitch: 1 }, 0.05);
    return s.plane.stalled && events.some((e) => e.kind === 'stall');
  });
check('a stalled plane drops its nose and sinks despite full back-stick',
  () => {
    const s = createFlight('free', 4);
    place(s, { speed: 40, throttle: 0, alt: 3000, pitch: 0.5, vs: 0 });
    fly(s, { pitch: 1 }, 20);
    return s.plane.pitch < 0 && s.plane.vs < 0;
  });

// --- Rings, bullseyes, combo ---------------------------------------------------

check('threading a ring banks it and grows the combo by half',
  () => {
    const s = createFlight('dawn', 8);
    const ring = s.rings[0];
    place(s, { x: ring.x, y: ring.y, alt: ring.alt, speed: 112 });
    stepFlight(s, {}, 0.016);
    return s.ringsHit === 1 && s.combo === 1.5 && s.nextRing === 1;
  });
check('a dead-centre pass is a bullseye worth 2000 at combo x1',
  () => {
    const s = createFlight('dawn', 8);
    const ring = s.rings[0];
    place(s, { x: ring.x, y: ring.y, alt: ring.alt, speed: 112 });
    stepFlight(s, {}, 0.016);
    return s.bullseyes === 1 && s.breakdown.rings === 2000;
  });
check('an off-centre pass still counts, at the plain 1000',
  () => {
    const s = createFlight('dawn', 8);
    const ring = s.rings[0];
    place(s, { x: ring.x + 100, y: ring.y, alt: ring.alt, speed: 112 });
    stepFlight(s, {}, 0.016);
    return s.ringsHit === 1 && s.bullseyes === 0 && s.breakdown.rings === 1000;
  });
check('the combo climbs half a step per ring and caps at x6',
  () => {
    const s = createFlight('dawn', 8);
    for (let i = 0; i < 12; i += 1) {
      const ring = s.rings[s.nextRing];
      place(s, { x: ring.x, y: ring.y, alt: ring.alt, speed: 112, vs: 0 });
      stepFlight(s, {}, 0.016);
    }
    return s.ringsHit === 12 && s.combo === 6 && s.bestCombo === 6;
  });
check('flying well past a ring misses it and resets the combo',
  () => {
    const s = createFlight('dawn', 8);
    const home = island('port-tideline');
    const ring = s.rings[0];
    const len = dist2d(home.x, home.y, ring.x, ring.y) || 1;
    const ux = (ring.x - home.x) / len; const uy = (ring.y - home.y) / len;
    s.combo = 3;
    place(s, { x: ring.x + ux * 900, y: ring.y + uy * 900, alt: ring.alt, speed: 112 });
    const events = stepFlight(s, {}, 0.016);
    return ring.missed && s.combo === 1 && events.some((e) => e.kind === 'miss');
  });

// --- Postmark Album ------------------------------------------------------------

check('skimming low over an island stamps its postmark for 500',
  () => {
    const s = createFlight('free', 6);
    const gull = island('gullrest');
    place(s, { x: gull.x, y: gull.y, alt: gull.h + 200, speed: 112 });
    stepFlight(s, {}, 0.016);
    return s.postmarks.includes('gullrest') && s.breakdown.postmarks === 500;
  });
check('passing high over an island stamps nothing',
  () => {
    const s = createFlight('free', 6);
    const gull = island('gullrest');
    place(s, { x: gull.x, y: gull.y, alt: gull.h + 1500, speed: 112 });
    stepFlight(s, {}, 0.016);
    return !s.postmarks.includes('gullrest') && s.breakdown.postmarks === 0;
  });
check('a postmark stamps once per island per flight, never twice',
  () => {
    const s = createFlight('free', 6);
    const gull = island('gullrest');
    place(s, { x: gull.x, y: gull.y, alt: gull.h + 200, speed: 112 });
    fly(s, {}, 5, 0.016);
    return s.postmarks.filter((id) => id === 'gullrest').length === 1
      && s.breakdown.postmarks === 500;
  });

// --- Thermals ------------------------------------------------------------------

check('inside a thermal column the model reports real lift',
  () => {
    const s = createFlight('free', 6);
    const t = THERMALS[0];
    place(s, { x: t.x, y: t.y, alt: 2000, speed: 112, vs: 0 });
    const events = stepFlight(s, {}, 0.05);
    return s.thermal.inside && s.thermal.strength > 0
      && events.some((e) => e.kind === 'thermal');
  });
check('over open sea away from any column there is no lift',
  () => {
    const s = createFlight('free', 6);
    place(s, { x: 600, y: 8500, alt: 2000, speed: 112, vs: 0 });
    stepFlight(s, {}, 0.05);
    return !s.thermal.inside && s.thermal.strength === 0;
  });
check('thermals top out: no lift above their ceiling',
  () => {
    const s = createFlight('free', 6);
    const t = THERMALS[0];
    place(s, { x: t.x, y: t.y, alt: 4500, speed: 112, vs: 0 });
    stepFlight(s, {}, 0.05);
    return !s.thermal.inside;
  });
check('thermal lift actually bends the vertical speed upward',
  () => {
    const t = THERMALS[3]; // Widow's Peak, the strongest column
    const inLift = createFlight('free', 6);
    place(inLift, { x: t.x, y: t.y, alt: 2000, speed: 112, vs: 0, pitch: 0 });
    const inStill = createFlight('free', 6);
    place(inStill, { x: 600, y: 8500, alt: 2000, speed: 112, vs: 0, pitch: 0 });
    stepFlight(inLift, {}, 0.05);
    stepFlight(inStill, {}, 0.05);
    return inLift.plane.vs > inStill.plane.vs + 50;
  });

// --- Flare cue and touchdown grades --------------------------------------------

check('low, slow and sinking on final raises the flare prompt',
  () => {
    const s = createFlight('free', 6);
    place(s, { x: 600, y: 8500, alt: 110, vs: -420, speed: 95, pitch: 0 });
    stepFlight(s, {}, 0.05);
    return s.flare.prompt === true && s.phase === 'flying';
  });
check('the flare prompt stays quiet up high',
  () => {
    const s = createFlight('free', 6);
    place(s, { x: 600, y: 8500, alt: 2400, vs: -420, speed: 95, pitch: 0 });
    stepFlight(s, {}, 0.05);
    return s.flare.prompt === false;
  });
check('a gentle airfield touchdown is a GREASER worth the full 1500',
  () => {
    const home = island('port-tideline');
    const s = touchdown({ x: home.x, y: home.y, alt: home.h + 1, vs: -100 });
    return s.phase === 'landed' && s.flare.grade === 'GREASER'
      && s.breakdown.landing === 1500;
  });
check('a firmer arrival grades FIRM and pays 70%',
  () => {
    const home = island('port-tideline');
    const s = touchdown({ x: home.x, y: home.y, alt: home.h + 1, vs: -320 });
    return s.phase === 'landed' && s.flare.grade === 'FIRM'
      && s.breakdown.landing === 1050;
  });
check('a heavy arrival grades HARD and pays 40%',
  () => {
    const home = island('port-tideline');
    const s = touchdown({ x: home.x, y: home.y, alt: home.h + 1, vs: -620 });
    return s.phase === 'landed' && s.flare.grade === 'HARD'
      && s.breakdown.landing === 600;
  });
check('arriving like a dropped piano is a crash, hull gone',
  () => {
    const home = island('port-tideline');
    const s = touchdown({ x: home.x, y: home.y, alt: home.h + 1, vs: -1100 });
    return s.phase === 'crashed' && s.flare.grade === 'CRASH' && s.plane.hull === 0;
  });
check('trapping aboard the carrier pays 3000 and completes the sortie',
  () => {
    const s = touchdown({
      sortie: 'carrier', x: CARRIER.x, y: CARRIER.y, alt: CARRIER.deckAlt + 1, vs: -110,
    });
    return s.phase === 'landed' && s.breakdown.landing === 3000 && s.objective.done;
  });
check('a gear-up landing scrapes the belly: hull drops to 65',
  () => {
    const home = island('port-tideline');
    const s = touchdown({ x: home.x, y: home.y, alt: home.h + 1, vs: -100, gear: false });
    return s.phase === 'landed' && s.plane.hull === 65;
  });
check('ditching gently at sea is survivable but bends the hull',
  () => {
    const s = touchdown({ x: 600, y: 8500, alt: 1, vs: -320 });
    return s.phase === 'landed' && s.plane.hull < 100 && s.plane.hull > 0;
  });

// --- Drops ---------------------------------------------------------------------

check('cargo dropped over the destination delivers for 2500',
  () => {
    const s = createFlight('cargo', 9);
    const target = island('juniper-isle');
    place(s, { x: target.x, y: target.y, alt: 1600, speed: 112 });
    stepFlight(s, { drop: true }, 0.016);
    return s.objective.done && s.breakdown.objective === 2500 && s.dropped === 1;
  });
check('cargo dropped wide of the island delivers nothing',
  () => {
    const s = createFlight('cargo', 9);
    place(s, { x: 600, y: 8500, alt: 1600, speed: 112 });
    stepFlight(s, { drop: true }, 0.016);
    return !s.objective.done && s.breakdown.objective === 0 && s.dropped === 1;
  });
check('water dropped on the fire douses it for 2500',
  () => {
    const s = createFlight('fire', 9);
    const target = island('cinder-holm');
    place(s, { x: target.x, y: target.y, alt: 1600, speed: 112 });
    stepFlight(s, { drop: true }, 0.016);
    return s.objective.done && s.breakdown.objective === 2500;
  });
check('the drop key does nothing on a ring sortie',
  () => {
    const s = createFlight('dawn', 9);
    stepFlight(s, { drop: true }, 0.016);
    return s.dropped === 0 && !s.objective.done;
  });

// --- Fuel, finishing, bookkeeping ------------------------------------------------

check('full throttle burns fuel; the tank only ever falls',
  () => {
    const s = createFlight('free', 11);
    place(s, { throttle: 1, alt: 3000 });
    fly(s, {}, 20);
    return s.plane.fuel < 100 && s.plane.fuel > 99;
  });
check('an empty tank kills the throttle and warns once',
  () => {
    const s = createFlight('free', 11);
    place(s, { fuel: 0, throttle: 0.8, alt: 3000 });
    const events = stepFlight(s, {}, 0.05);
    return s.plane.throttle === 0 && events.some((e) => e.kind === 'fuel');
  });
check('finishing under par pays the time bonus exactly once',
  () => {
    const s = createFlight('dawn', 11);
    s.time = 10; // par is 150 s, so 140 spare seconds at 25 points each
    const first = finishSortie(s);
    const scoreAfterFirst = s.score;
    const second = finishSortie(s);
    return first.breakdown.timeBonus === 3500
      && s.score === scoreAfterFirst && second === first;
  });
check('scoreEvent pays through one door into score and log',
  () => {
    const s = createFlight('dawn', 11);
    const event = scoreEvent(s, 'test', 'TEST +250', 250);
    return s.score === 250 && s.events.includes(event) && event.points === 250;
  });
check('a hitched frame cannot teleport: dt clamps to 0.05 s',
  () => {
    const s = createFlight('dawn', 11);
    stepFlight(s, {}, 5);
    return near(s.time, 0.05);
  });
check('gear toggles on input and the recorder samples the flight',
  () => {
    const s = createFlight('free', 11);
    stepFlight(s, { gear: true }, 0.05);
    fly(s, {}, 11);
    return s.plane.gear === true && s.recorder.length >= 2
      && s.recorder[0].alt === 1600;
  });

// --- Verdict ---------------------------------------------------------------------

for (const failure of failures) console.log(`FAIL ${failure}`);
console.log(`selftest: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
