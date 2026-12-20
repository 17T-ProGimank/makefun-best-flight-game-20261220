// Pure flight model: throttle, pitch, roll, stall, fuel, wind, hull and
// landing grades. No DOM here, so tools/selftest.mjs can fly it headlessly.
import { clamp, wrapDegrees, headingVector, STALL_SPEED_KT, MAX_SPEED_KT, MAX_ALTITUDE_FT } from "./config.js";
import { terrainHeightFt, AIRFIELDS, CARRIER, isOverRunway, alongRunway } from "./world-islands.js";

export function createPlane(spawn = {}) {
  return {
    x: spawn.x ?? 3000, z: spawn.z ?? 1800, altFt: spawn.altFt ?? 1100,
    heading: spawn.heading ?? 40, pitchDeg: 0, rollDeg: 0,
    speedKt: spawn.speedKt ?? 138, throttle: spawn.throttle ?? 0.72,
    verticalFpm: 0, fuel: spawn.fuel ?? 100, hull: spawn.hull ?? 100,
    stalled: false, onGround: false, crashed: false, gearDown: true,
    windKt: spawn.windKt ?? 9, windFromDeg: spawn.windFromDeg ?? 250,
    assist: spawn.assist ?? true,
  };
}

// input: {pitch -1..1 (pull up positive), roll -1..1, throttleDelta, brake}
export function stepFlight(plane, input, dt, env = {}) {
  if (plane.crashed) return plane;
  const gust = env.gustKt ?? 0;
  plane.throttle = clamp(plane.throttle + (input.throttleDelta ?? 0) * dt, 0, 1);

  // Roll banks the aircraft; bank is what actually turns it.
  const rollTarget = (input.roll ?? 0) * 58;
  plane.rollDeg += (rollTarget - plane.rollDeg) * Math.min(1, dt * 3.2);
  if (plane.assist && Math.abs(input.roll ?? 0) < 0.05) plane.rollDeg *= Math.pow(0.35, dt);
  const turnRate = (plane.rollDeg / 58) * 26 * clamp(plane.speedKt / 130, 0.45, 1.25);
  plane.heading = wrapDegrees(plane.heading + turnRate * dt);

  // Pitch trades speed for height; the engine fights drag and gravity.
  const pitchTarget = (input.pitch ?? 0) * 24;
  plane.pitchDeg += (pitchTarget - plane.pitchDeg) * Math.min(1, dt * 2.6);
  const thrustKt = plane.throttle * 205;
  const dragKt = 34 + plane.speedKt * 0.52 + Math.abs(plane.rollDeg) * 0.22;
  const gravityKt = Math.sin((plane.pitchDeg * Math.PI) / 180) * 118;
  plane.speedKt += (thrustKt - dragKt - gravityKt) * 0.16 * dt * 4;
  if (input.brake) plane.speedKt -= 26 * dt;
  plane.speedKt = clamp(plane.speedKt, 0, MAX_SPEED_KT + 30);

  plane.stalled = plane.speedKt < STALL_SPEED_KT && !plane.onGround;
  let climbFpm = Math.sin((plane.pitchDeg * Math.PI) / 180) * plane.speedKt * 86;
  if (plane.stalled) climbFpm -= (STALL_SPEED_KT - plane.speedKt) * 46 + 650;
  plane.verticalFpm += (climbFpm - plane.verticalFpm) * Math.min(1, dt * 2.2);
  plane.altFt += (plane.verticalFpm / 60) * dt;
  plane.altFt = Math.min(plane.altFt, MAX_ALTITUDE_FT);

  // Ground track: airspeed along heading plus wind drift and storm gusts.
  const fwd = headingVector(plane.heading);
  const wind = headingVector(plane.windFromDeg + 180);
  const unitsPerSecond = plane.speedKt * 0.62;         // chart units per second
  const windUnits = (plane.windKt + gust) * 0.62;
  plane.x += (fwd.x * unitsPerSecond + wind.x * windUnits) * dt;
  plane.z += (fwd.z * unitsPerSecond + wind.z * windUnits) * dt;
  plane.x = clamp(plane.x, 250, 14750);
  plane.z = clamp(plane.z, 250, 14750);

  // Fuel burn grows with throttle; an empty tank means a glide, not a stop.
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.85));
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.5);

  resolveGroundContact(plane, dt);
  return plane;
}

export function groundSurfaceAt(plane) {
  for (const field of AIRFIELDS) {
    if (isOverRunway(field, plane.x, plane.z, 30)) {
      return { kind: "runway", field, elevFt: field.elevFt };
    }
  }
  if (isOverRunway(CARRIER, plane.x, plane.z, 10)) {
    return { kind: "carrier", field: CARRIER, elevFt: CARRIER.deckAltFt };
  }
  const terrain = terrainHeightFt(plane.x, plane.z);
  if (terrain > 25) return { kind: "terrain", elevFt: terrain };
  return { kind: "water", elevFt: 0 };
}

export function landingGrade(sinkFpm, speedKt, alignedDeg = 0) {
  const sink = Math.abs(sinkFpm);
  if (sink > 1450 || speedKt > 168 || Math.abs(alignedDeg) > 42) {
    return { grade: "CRASH", points: 0, hullDamage: 100, label: "Crashed — hull lost" };
  }
  if (sink > 900 || speedKt > 138) {
    return { grade: "HARD", points: 250, hullDamage: 26, label: "Hard arrival — gear bent" };
  }
  if (sink > 480 || speedKt > 112) {
    return { grade: "FIRM", points: 650, hullDamage: 7, label: "Firm touchdown" };
  }
  return { grade: "SMOOTH", points: 1200, hullDamage: 0, label: "Smooth as poured honey" };
}

function resolveGroundContact(plane, dt) {
  const surface = groundSurfaceAt(plane);
  const floor = surface.elevFt + 14;
  if (plane.altFt > floor + 2) { plane.onGround = false; return; }
  const sink = plane.verticalFpm;
  if (!plane.onGround && sink < -120) {
    const align = surface.field ? Math.abs(((plane.heading - surface.field.heading + 540) % 360) - 180) : 0;
    const aligned = Math.min(align, Math.abs(align - 180));
    plane.lastTouchdown = {
      surface: surface.kind, fieldId: surface.field?.id ?? null,
      ...landingGrade(sink, plane.speedKt, surface.kind === "water" ? 0 : aligned),
      sinkFpm: Math.round(sink), speedKt: Math.round(plane.speedKt),
    };
    if (surface.kind === "water" && plane.speedKt > 78) {
      plane.lastTouchdown = { surface: "water", grade: "DITCHED", points: 0, hullDamage: 55,
        label: "Ditched in the swell", sinkFpm: Math.round(sink), speedKt: Math.round(plane.speedKt) };
    }
    if (surface.kind === "terrain" && plane.speedKt > 55) {
      plane.lastTouchdown.hullDamage = Math.max(plane.lastTouchdown.hullDamage, 48);
      plane.lastTouchdown.label = "Struck the hillside";
    }
    plane.hull = clamp(plane.hull - plane.lastTouchdown.hullDamage, 0, 100);
    if (plane.hull <= 0) plane.crashed = true;
    plane.justTouchedDown = true;
  }
  plane.altFt = floor;
  plane.verticalFpm = Math.max(0, plane.verticalFpm);
  plane.onGround = true;
  plane.pitchDeg *= Math.pow(0.02, dt);
  plane.rollDeg *= Math.pow(0.02, dt);
  const friction = surface.kind === "water" ? 42 : 17;
  plane.speedKt = Math.max(0, plane.speedKt - friction * dt -
    (plane.throttle < 0.25 ? 9 * dt : 0));
  if (plane.throttle > 0.82 && plane.speedKt > 74 && surface.kind !== "water") {
    plane.altFt = floor + 26; plane.onGround = false;   // rotate and lift off again
    plane.verticalFpm = 620;
  }
}

export function carrierTrapQuality(plane) {
  const p = alongRunway(CARRIER, plane.x, plane.z);
  if (Math.abs(p.side) > CARRIER.width / 2) return null;
  const wire = CARRIER.length * 0.18;                    // arrestor wires aft of centre
  const off = Math.abs(p.along + wire);
  if (off < 90) return { grade: "PERFECT TRAP", points: 1800 };
  if (off < 260) return { grade: "TRAP", points: 1250 };
  return { grade: "LONG LANDING", points: 700 };
}

// Cargo and water drops: the crate keeps the aircraft's ground track, then falls.
export function simulateDrop(plane, target, kind = "cargo") {
  const fallSeconds = Math.sqrt(Math.max(0, plane.altFt - (target.altFt ?? 0)) / 16);
  const fwd = headingVector(plane.heading);
  const drift = plane.speedKt * 0.62 * fallSeconds * 0.82;
  const landX = plane.x + fwd.x * drift;
  const landZ = plane.z + fwd.z * drift;
  const miss = Math.hypot(landX - target.x, landZ - target.z);
  const radius = target.radius ?? 320;
  let grade = "MISSED", points = 0;
  if (miss < radius * 0.28) { grade = kind === "water" ? "FIRE DROWNED" : "ON THE MARK"; points = 1100; }
  else if (miss < radius * 0.62) { grade = kind === "water" ? "FIRE CHECKED" : "CLOSE DROP"; points = 700; }
  else if (miss < radius) { grade = "SPLASHED NEAR"; points = 320; }
  return { landX, landZ, missUnits: Math.round(miss), grade, points, fallSeconds };
}

export function dropAimPoint(plane, targetAltFt = 0) {
  const probe = simulateDrop(plane, { x: plane.x, z: plane.z, altFt: targetAltFt, radius: 1 });
  return { x: probe.landX, z: probe.landZ, fallSeconds: probe.fallSeconds };
}
