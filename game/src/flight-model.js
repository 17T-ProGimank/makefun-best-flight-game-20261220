// ============================================================================
// TIDELINE POST — Golden-Hour Island Mail · flight-model.js
// The aeroplane, the scoring, and the truth. Pure simulation: no DOM, no
// network, no Math.random — same seed + same inputs reproduces the same
// flight bit for bit (replays, ghosts, honest tests). The renderer only
// READS this state; the main loop feeds inputs and listens to events.
//
// The r2 additions are real mechanics, not paint:
//   - Postmark Album: skim low over an island, its postmark stamps in, +500.
//   - Thermals: rising-air columns that genuinely lift the plane for free.
//   - Flare cue: low, slow, sinking on short final raises flare.prompt for
//     the HUD; touchdown is graded GREASER / FIRM / HARD / crash by sink.
// ============================================================================

import {
  WORLD, ISLANDS, CARRIER, SORTIES, THERMALS,
  clamp, wrapAngle, dist2d, mulberry32, fmtInt,
} from './config.js';

/** Below this airspeed (knots) the wing gives up and the nose drops. */
export const STALL_SPEED = 55;
/** Flat-out airspeed in knots; the throttle curve tops out here. */
export const MAX_SPEED = 168;

// Tuning, named so the feel can be argued about in one place.
const START_ALT = 1600, START_SPEED = 112;      // airborne start, ft / knots
const RING_RADIUS = 150, RING_PASS_BEYOND = 700;
const BULLSEYE_FRACTION = 0.38;
const RING_POINTS = 1000, BULLSEYE_POINTS = 2000;
const POSTMARK_POINTS = 500, OBJECTIVE_POINTS = 2500;
const CARRIER_LANDING_POINTS = 3000, AIRFIELD_LANDING_POINTS = 1500;
const POSTMARK_CEILING = 650;   // ft above summit that still stamps
const THERMAL_CEILING = 4200;   // ft; thermals top out here
const CEILING = 6500;           // ft; the little mail plane's happy limit
const RECORDER_INTERVAL = 0.5;  // s between flight-recorder samples

// --- Lookups -----------------------------------------------------------------

function islandById(id) {
  return ISLANDS.find((island) => island.id === id) ?? null;
}
function sortieById(id) {
  return SORTIES.find((sortie) => sortie.id === id) ?? SORTIES[0];
}
/** Accept a sortie object or a sortie id, return the object. */
function resolveSortie(sortie) {
  return sortie && typeof sortie === 'object' ? sortie : sortieById(sortie);
}
/** Where a sortie is headed: an island, the carrier, or nowhere (free). */
function destinationOf(sortie) {
  if (sortie.toId) return islandById(sortie.toId);
  return sortie.kind === 'carrier' ? CARRIER : null;
}
/** Heading (rad, 0=north, clockwise) pointing from one place to another. */
function headingToward(fromX, fromY, toX, toY) {
  return Math.atan2(toX - fromX, -(toY - fromY)); // dx=sin h, dy=-cos h
}

// --- Ring routes -------------------------------------------------------------

/**
 * Deterministic ring route for a sortie: interpolated home -> destination
 * (the carrier for the trap), pushed sideways by a sine weave so the route
 * asks for gentle S-turns, with an altitude profile swelling to mid-route
 * and settling for the arrival. Seeded jitter keeps seeds distinct.
 * Free flight has no rings.
 */
export function ringRouteFor(sortie, seed) {
  const s = resolveSortie(sortie);
  if (!s || s.kind === 'free' || s.ringCount <= 0) return [];
  const from = islandById(s.fromId) ?? ISLANDS[0];
  const to = destinationOf(s) ?? from;
  const rng = mulberry32((seed >>> 0) ^ Math.imul(s.num, 0x9e3779b1));
  const dx = to.x - from.x, dy = to.y - from.y;
  const routeLen = Math.hypot(dx, dy) || 1;
  const px = -dy / routeLen, py = dx / routeLen; // right-hand perpendicular
  const weavePhase = rng() * Math.PI * 2;
  const weaveFreq = 2.2 + rng() * 1.1;  // full S-waves along the route
  const weaveAmp = 320 + rng() * 180;   // world units of lateral offset
  const rings = [];
  for (let i = 0; i < s.ringCount; i++) {
    // 8%..92% of the route: clear of departure, room to set up the arrival.
    const t = s.ringCount === 1 ? 0.5 : 0.08 + 0.84 * (i / (s.ringCount - 1));
    const lateral = Math.sin(weavePhase + t * weaveFreq * Math.PI * 2) * weaveAmp
      + (rng() - 0.5) * 140;
    const alt = clamp(1150 + Math.sin(t * Math.PI) * 1150 + (rng() - 0.5) * 320, 900, 2600);
    rings.push({
      x: clamp(from.x + dx * t + px * lateral, 200, WORLD.w - 200),
      y: clamp(from.y + dy * t + py * lateral, 200, WORLD.h - 200),
      alt: Math.round(alt), r: RING_RADIUS, hit: false, missed: false,
    });
  }
  return rings;
}

/** Total rings across the whole sortie board (84). */
export function totalRingCount() {
  return SORTIES.reduce((sum, sortie) => sum + sortie.ringCount, 0);
}

// --- Terrain -----------------------------------------------------------------

/** True when (x, y) lies over the carrier's deck rectangle. */
function onCarrierDeck(x, y) {
  const dx = x - CARRIER.x, dy = y - CARRIER.y;
  const sin = Math.sin(CARRIER.heading), cos = Math.cos(CARRIER.heading);
  const along = dx * sin - dy * cos;   // forward vector is (sin h, -cos h)
  const across = dx * cos + dy * sin;  // right vector is (cos h, sin h)
  return Math.abs(along) <= CARRIER.length / 2
    && Math.abs(across) <= CARRIER.width / 2;
}

/**
 * Height of the solid surface at (x, y), in feet. Islands are smooth hills:
 * full summit at the centre, smoothstep falloff to sea level at the shore,
 * so a low pass feels ground rise gradually. The carrier deck overrides the
 * sea with its flat 70 ft. Open water is 0.
 */
export function groundHeightAt(x, y) {
  if (onCarrierDeck(x, y)) return CARRIER.deckAlt;
  let ground = 0;
  for (const island of ISLANDS) {
    const d = dist2d(x, y, island.x, island.y);
    if (d >= island.r) continue;
    const u = 1 - d / island.r;           // 1 at summit, 0 at shoreline
    ground = Math.max(ground, island.h * u * u * (3 - 2 * u));
  }
  return ground;
}

/** The closest island centre and the distance to it. */
export function nearestIsland(x, y) {
  let best = null, bestD = Infinity;
  for (const island of ISLANDS) {
    const d = dist2d(x, y, island.x, island.y);
    if (d < bestD) { bestD = d; best = island; }
  }
  return { island: best, d: bestD };
}

/** The island whose disc contains (x, y), or null over open sea. */
export function islandAt(x, y) {
  const { island, d } = nearestIsland(x, y);
  return island && d < island.r ? island : null;
}

// --- Scoring helpers ---------------------------------------------------------

/**
 * What a sortie is worth at par: every ring at a solid 1,500 (a bullseye or
 * two covers the misses) plus 2,500 for objective/landing/time-bonus.
 * Free flight is worth nothing but the view.
 */
export function parScoreFor(sortie) {
  const s = resolveSortie(sortie);
  return !s || s.kind === 'free' ? 0 : s.ringCount * 1500 + 2500;
}

/** Letter medal for score / parScore. */
export function medalFor(ratio) {
  if (ratio >= 1.15) return 'S';
  if (ratio >= 0.9) return 'A';
  if (ratio >= 0.65) return 'B';
  if (ratio >= 0.4) return 'C';
  return '—';
}

/**
 * Add points and record an event. The main loop uses this for staging beats
 * so every point flows through one door into the log the debrief reads.
 */
export function scoreEvent(state, kind, text, points) {
  const pts = points ?? 0;
  state.score += pts;
  const event = { t: state.time, kind, text, points: pts };
  state.events.push(event);
  return event;
}

// --- Flight creation ---------------------------------------------------------

function objectiveLabel(sortie) {
  const to = destinationOf(sortie);
  const toName = to ? to.name : 'the horizon';
  switch (sortie.kind) {
    case 'rings': return `Thread the dawn rings to ${toName}`;
    case 'cargo': return `Drop the cargo over ${toName}`;
    case 'fire': return `Drop water on the fire at ${toName}`;
    case 'rescue': return `Thread the rings and reach ${toName}`;
    case 'night': return `Thread the night rings to ${toName}`;
    case 'canyon': return `Thread the canyon rings to ${toName} and land`;
    case 'carrier': return `Thread the rings and trap aboard ${CARRIER.name}`;
    case 'free': return 'Free flight — collect postmarks, chase the light';
    default: return `Fly to ${toName}`;
  }
}

/**
 * Fresh flight state. Starts airborne over the home island at 1,600 ft /
 * 112 knots, pointed at the destination, cruise throttle set — flying from
 * the first frame, not wrestling a takeoff roll. Wind comes from the seed.
 */
export function createFlight(sortieId, seed = 1) {
  const sortie = sortieById(sortieId);
  const from = islandById(sortie.fromId) ?? ISLANDS[0];
  const to = destinationOf(sortie);
  const rng = mulberry32(seed >>> 0);
  return {
    sortie, seed, time: 0,
    phase: 'flying', // 'flying' | 'landed' | 'crashed'
    view: 'chase', paused: false, help: false, muted: false,
    plane: {
      x: from.x, y: from.y, alt: START_ALT, speed: START_SPEED, vs: 0,
      heading: to ? headingToward(from.x, from.y, to.x, to.y) : Math.PI / 4,
      pitch: 0, bank: 0, throttle: 0.62, gear: false,
      fuel: 100, hull: 100, stalled: false, onGround: false,
    },
    wind: { dir: rng() * Math.PI * 2, speed: 6 + rng() * 10, gust: 0 },
    rings: ringRouteFor(sortie, seed),
    nextRing: 0, ringsHit: 0, bullseyes: 0,
    combo: 1, bestCombo: 1, score: 0,
    breakdown: { rings: 0, postmarks: 0, objective: 0, landing: 0, timeBonus: 0 },
    postmarks: [],
    thermal: { inside: false, strength: 0 },
    flare: { prompt: false, grade: null },
    objective: { label: objectiveLabel(sortie), done: false },
    events: [],
    recorder: [{ t: 0, alt: START_ALT, speed: START_SPEED, score: 0 }],
    dropped: 0, result: null, message: '',
    _finished: false, _recTimer: 0, _fuelEmptyWarned: false, // internal
  };
}

// --- Finishing ---------------------------------------------------------------

/**
 * Close the books: add the time bonus once (guarded), work out the medal,
 * return the debrief result. Safe to call twice — no double-paying.
 */
export function finishSortie(state) {
  if (state._finished && state.result) return state.result;
  state._finished = true;
  const sortie = state.sortie;
  const timeBonus = sortie.par > 0 && state.time < sortie.par
    ? Math.round((sortie.par - state.time) * 25) : 0;
  if (timeBonus > 0) {
    state.breakdown.timeBonus += timeBonus;
    state.score += timeBonus;
  }
  const parScore = parScoreFor(sortie);
  state.result = {
    sortieId: sortie.id, title: sortie.title, score: state.score,
    breakdown: { ...state.breakdown },
    medal: parScore > 0 ? medalFor(state.score / parScore) : '—',
    par: sortie.par, time: state.time,
    ringsHit: state.ringsHit, bullseyes: state.bullseyes,
    postmarks: [...state.postmarks], bestCombo: state.bestCombo,
    flareGrade: state.flare.grade, recorder: state.recorder,
  };
  return state.result;
}

// --- The step ----------------------------------------------------------------
// input = { pitch: -1..1 (positive climbs), bank: -1..1 (positive turns
// right), throttleDelta: -1..1, drop: bool, gear: bool (caller edge-triggers
// the toggle) }. dt seconds, clamped to 0.05 so a hitched frame can never
// teleport the plane through a ring, an island, or the deck. Mutates state;
// returns events created this tick (also appended to state.events).

export function stepFlight(state, input = {}, dt = 0) {
  const newEvents = [];
  if (state.phase !== 'flying' || state.paused) return newEvents;
  const step = clamp(dt, 0, 0.05);
  if (step <= 0) return newEvents;
  state.time += step;
  const plane = state.plane, sortie = state.sortie;

  // Emit an event, optionally paying points into a breakdown bucket.
  const emit = (kind, text, points = 0, bucket = null) => {
    if (bucket) state.breakdown[bucket] += points;
    const event = scoreEvent(state, kind, text, points);
    newEvents.push(event);
    state.message = text;
    return event;
  };

  // Controls. Pitch/bank ease toward the stick; a stalled wing overrides
  // the pilot and drops the nose on its own.
  if (input.gear) {
    plane.gear = !plane.gear;
    emit('gear', plane.gear ? 'GEAR DOWN' : 'GEAR UP');
  }
  const pitchIn = clamp(input.pitch ?? 0, -1, 1);
  const bankIn = clamp(input.bank ?? 0, -1, 1);
  plane.throttle = clamp(
    plane.throttle + clamp(input.throttleDelta ?? 0, -1, 1) * step * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  const desiredPitch = plane.stalled ? -0.55 : pitchIn;
  plane.pitch += (desiredPitch - plane.pitch) * Math.min(1, step * 3.5);
  plane.bank += (bankIn - plane.bank) * Math.min(1, step * 4);

  // Airspeed: throttle sets a target, pitch trades speed for height, the
  // plane chases with a lag — energy management as a feeling, not a switch.
  const targetSpeed = clamp(38 + plane.throttle * 130 - plane.pitch * 22, 0, MAX_SPEED);
  plane.speed = clamp(
    plane.speed + (targetSpeed - plane.speed) * Math.min(1, step * 0.55),
    0, MAX_SPEED);
  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < STALL_SPEED;
  if (plane.stalled && !wasStalled) emit('stall', 'STALL — nose down, add power');

  // Bank turns the nose; faster flight turns wider for the same bank.
  plane.heading = wrapAngle(
    plane.heading + plane.bank * 0.55 * (plane.speed / 110) * step);

  // Thermals: strongest column the plane is inside; lift fades toward the
  // rim so the core is worth circling for. Tops out at the ceiling.
  let thermalStrength = 0;
  if (plane.alt < THERMAL_CEILING) {
    for (const thermal of THERMALS) {
      const d = dist2d(plane.x, plane.y, thermal.x, thermal.y);
      if (d < thermal.r) {
        thermalStrength = Math.max(
          thermalStrength, thermal.strength * (1 - 0.55 * (d / thermal.r)));
      }
    }
  }
  const wasInThermal = state.thermal.inside;
  state.thermal.inside = thermalStrength > 0;
  state.thermal.strength = Math.round(thermalStrength);
  if (state.thermal.inside && !wasInThermal) {
    emit('thermal', `THERMAL LIFT +${fmtInt(state.thermal.strength)} fpm`);
  }

  // Vertical speed. Gusts breathe on a slow seeded sine, nudging sink so no
  // two approaches are quite the same. A stall adds its forced sink.
  state.wind.gust = Math.sin(state.time * 0.7 + state.seed) * state.wind.speed * 0.35;
  let targetVs = plane.pitch * plane.speed * 16 + thermalStrength
    + state.wind.gust * 6;
  if (plane.stalled) targetVs -= 900;
  plane.vs += (targetVs - plane.vs) * Math.min(1, step * 2.2);
  plane.alt += (plane.vs / 60) * step;
  if (plane.alt > CEILING) { plane.alt = CEILING; plane.vs = Math.min(plane.vs, 0); }

  // Position: ground speed along heading, plus a gentle push from the wind
  // (wind.dir is the direction it blows TOWARD).
  const groundSpeed = plane.speed * 1.7;
  plane.x += (Math.sin(plane.heading) * groundSpeed
    + Math.sin(state.wind.dir) * state.wind.speed * 0.9) * step;
  plane.y += (-Math.cos(plane.heading) * groundSpeed
    - Math.cos(state.wind.dir) * state.wind.speed * 0.9) * step;
  plane.x = clamp(plane.x, 0, WORLD.w);
  plane.y = clamp(plane.y, 0, WORLD.h);

  // Fuel: 0.55/min at full throttle, scaled by throttle.
  plane.fuel = clamp(plane.fuel - 0.55 * plane.throttle * (step / 60), 0, 100);
  if (plane.fuel <= 0 && !state._fuelEmptyWarned) {
    state._fuelEmptyWarned = true;
    emit('fuel', 'FUEL EMPTY — glide her home');
  }

  // Rings: only the next one counts, the route is a story told in order.
  // Distance mixes horizontal offset with altitude error softened by 0.55,
  // because judging height is harder than judging position.
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    const combined = Math.hypot(
      dist2d(plane.x, plane.y, ring.x, ring.y),
      Math.abs(plane.alt - ring.alt) * 0.55);
    if (combined < ring.r) {
      const bullseye = combined < BULLSEYE_FRACTION * ring.r;
      const points = Math.round((bullseye ? BULLSEYE_POINTS : RING_POINTS) * state.combo);
      const comboUsed = state.combo;
      ring.hit = true;
      state.ringsHit += 1;
      if (bullseye) state.bullseyes += 1;
      state.combo = Math.min(6, state.combo + 0.5);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.nextRing += 1;
      emit(bullseye ? 'bullseye' : 'ring',
        `${bullseye ? 'BULLSEYE' : 'RING'} +${fmtInt(points)} · Combo x${comboUsed.toFixed(1)}`,
        points, 'rings');
    } else {
      // Missed: flown well past the ring along the route direction, measured
      // from the previous route point (home island for the first ring).
      const prev = state.nextRing === 0
        ? (islandById(sortie.fromId) ?? ISLANDS[0])
        : state.rings[state.nextRing - 1];
      const rdx = ring.x - prev.x, rdy = ring.y - prev.y;
      const beyond = ((plane.x - ring.x) * rdx + (plane.y - ring.y) * rdy)
        / (Math.hypot(rdx, rdy) || 1);
      if (beyond > RING_PASS_BEYOND) {
        ring.missed = true;
        state.combo = 1;
        state.nextRing += 1;
        emit('miss', 'RING MISSED · Combo reset');
      }
    }
    // Route-flown objectives complete when every ring is resolved; cargo and
    // fire keep their objective for the drop itself.
    if (state.nextRing >= state.rings.length && state.rings.length > 0
      && !state.objective.done
      && ['rings', 'night', 'rescue', 'canyon'].includes(sortie.kind)) {
      state.objective.done = true;
      emit('objective', 'OBJECTIVE COMPLETE · route flown');
    }
  }

  // Postmark Album: skim below summit+650 ft inside 95% of an island's
  // radius and its postmark stamps in, once per island per flight — the
  // completionist's second game hiding inside every sortie.
  for (const island of ISLANDS) {
    if (state.postmarks.includes(island.id)) continue;
    if (plane.alt >= island.h + POSTMARK_CEILING) continue;
    if (dist2d(plane.x, plane.y, island.x, island.y) < island.r * 0.95) {
      state.postmarks.push(island.id);
      emit('postmark', `POSTMARK · ${island.name} +${fmtInt(POSTMARK_POINTS)}`,
        POSTMARK_POINTS, 'postmarks');
    }
  }

  // Cargo / water drop over the destination island.
  if (input.drop && (sortie.kind === 'cargo' || sortie.kind === 'fire')
    && !state.objective.done) {
    state.dropped += 1;
    const target = islandById(sortie.toId);
    if (target && dist2d(plane.x, plane.y, target.x, target.y) < target.r) {
      state.objective.done = true;
      emit('objective',
        sortie.kind === 'cargo'
          ? `CARGO DELIVERED · ${target.name} +${fmtInt(OBJECTIVE_POINTS)}`
          : `FIRE DOUSED · ${target.name} +${fmtInt(OBJECTIVE_POINTS)}`,
        OBJECTIVE_POINTS, 'objective');
    } else {
      emit('drop-miss', sortie.kind === 'cargo'
        ? 'CARGO AWAY — wide of the island' : 'WATER AWAY — wide of the fire');
    }
  }

  // Flare cue: short final, sinking, low, speed in hand — raise the nose.
  const ground = groundHeightAt(plane.x, plane.y);
  state.flare.prompt = plane.vs < -250
    && plane.alt - ground < 160 && plane.speed < 130;

  // Touchdown, graded purely by sink rate at contact.
  if (plane.alt <= ground + 2) {
    const impactVs = plane.vs;
    const onDeck = onCarrierDeck(plane.x, plane.y);
    const island = islandAt(plane.x, plane.y);
    const onAirfield = Boolean(island && island.airfield);
    const grade = impactVs > -180 ? 'GREASER'
      : impactVs > -420 ? 'FIRM'
      : impactVs > -800 ? 'HARD' : 'CRASH';
    state.flare.grade = grade;
    state.flare.prompt = false;
    plane.alt = ground;
    plane.onGround = true;

    if (!plane.gear && grade !== 'CRASH') {
      plane.hull = clamp(plane.hull - 35, 0, 100);
      emit('gear-up', 'GEAR-UP LANDING — belly scraped, hull damaged');
    }

    if (grade === 'CRASH') {
      plane.hull = clamp(plane.hull - 100, 0, 100);
      state.phase = 'crashed';
      emit('crash', onDeck
        ? 'DECK STRIKE — she hit the Tideline hard'
        : 'CRASH — the mail will be late');
    } else if (onDeck || onAirfield) {
      // A proper landing. Points scale with grade; the deck pays double
      // because the deck is showing off.
      const scale = grade === 'GREASER' ? 1 : grade === 'FIRM' ? 0.7 : 0.4;
      const points = Math.round(
        (onDeck ? CARRIER_LANDING_POINTS : AIRFIELD_LANDING_POINTS) * scale);
      if (onDeck && sortie.kind === 'carrier') state.objective.done = true;
      if (island && sortie.kind === 'canyon' && island.id === sortie.toId) {
        state.objective.done = true;
      }
      state.phase = 'landed';
      emit('landing',
        `${grade} ${onDeck ? 'TRAP' : 'LANDING'} · ${onDeck ? CARRIER.name : island.name} +${fmtInt(points)}`,
        points, 'landing');
    } else {
      // Water or rough terrain: survivable if gentle, expensive if not.
      plane.hull = clamp(plane.hull - clamp((-impactVs - 120) / 10, 5, 80), 0, 100);
      if (impactVs < -800 || plane.hull <= 0) {
        state.phase = 'crashed';
        emit('crash', ground <= 0
          ? 'DITCHED HARD — the sea keeps the mail'
          : 'CRASH — the hillside was not a runway');
      } else {
        state.phase = 'landed';
        emit('landing', ground <= 0
          ? `${grade} DITCHING — afloat, more or less`
          : `${grade} ROUGH LANDING — walk away from that one`);
      }
    }
    plane.vs = 0;
    plane.speed = 0;

    // Close the books; surface the time bonus as its own event for the HUD,
    // without paying it twice.
    const result = finishSortie(state);
    if (result.breakdown.timeBonus > 0) {
      const bonusEvent = {
        t: state.time, kind: 'time-bonus',
        text: `TIME BONUS +${fmtInt(result.breakdown.timeBonus)}`,
        points: result.breakdown.timeBonus,
      };
      state.events.push(bonusEvent);
      newEvents.push(bonusEvent);
    }
  }

  // Flight recorder: a sample every half second for the debrief graph.
  state._recTimer += step;
  if (state._recTimer >= RECORDER_INTERVAL) {
    state._recTimer -= RECORDER_INTERVAL;
    state.recorder.push({
      t: Math.round(state.time * 10) / 10,
      alt: Math.round(plane.alt), speed: Math.round(plane.speed),
      score: state.score,
    });
  }
  return newEvents;
}
