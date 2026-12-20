// Headless self-test: flies the pure logic modules and checks the counts
// the title promises. Run: node tools/selftest.mjs
import assert from "node:assert/strict";
import { ISLANDS, AIRFIELDS, CARRIER, WORLD_COUNTS, terrainHeightFt, isOverRunway } from "../game/src/world-islands.js";
import { ROUTES, ALL_RINGS, ringCount, ringPassQuality } from "../game/src/routes-rings.js";
import { createPlane, stepFlight, landingGrade, simulateDrop, dropAimPoint,
  carrierTrapQuality, groundSurfaceAt } from "../game/src/flight-model.js";
import { SORTIES, buildObjectives, createScoreState, awardPoints, breakCombo, medalFor } from "../game/src/missions.js";
import { makeRng, wrapDegrees, angleDeltaDeg, bearingTo, formatClock } from "../game/src/config.js";
import { projectPoint, createCamera } from "../game/src/camera-projection.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`); };

// Quantified world counts (must match the submission title).
check("20 islands", () => assert.equal(ISLANDS.length, 20));
check("island names unique", () => assert.equal(new Set(ISLANDS.map((i) => i.name)).size, 20));
check("84 rings total", () => assert.equal(ringCount(), 84));
check("6 routes", () => assert.equal(ROUTES.length, 6));
check("route ring counts sum to 84", () =>
  assert.equal(ROUTES.reduce((n, r) => n + r.rings.length, 0), 84));
check("4 airfields + carrier", () => { assert.equal(AIRFIELDS.length, 4); assert.ok(CARRIER); });
check("7 sorties + free flight", () => assert.equal(SORTIES.length, 8));
check("world counts agree", () => {
  assert.equal(WORLD_COUNTS.islands, 20); assert.equal(WORLD_COUNTS.airfields, 4);
});
check("every island has a coast and props", () => {
  for (const island of ISLANDS) {
    assert.equal(island.coast.length, 28);
    assert.ok(island.trees.length > 0);
  }
});
check("port islands have buildings", () => {
  for (const island of ISLANDS.filter((i) => i.type === "port")) {
    assert.ok(island.buildings.length >= 20);
  }
});
check("all rings inside the chart", () => {
  for (const ring of ALL_RINGS) {
    assert.ok(ring.x > 0 && ring.x < 15000 && ring.z > 0 && ring.z < 15000);
    assert.ok(ring.altFt > 300 && ring.altFt < 3200);
  }
});

// Determinism and helpers.
check("seeded rng is deterministic", () => {
  const a = makeRng(42), b = makeRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});
check("wrapDegrees", () => { assert.equal(wrapDegrees(370), 10); assert.equal(wrapDegrees(-10), 350); });
check("angleDeltaDeg wraps", () => assert.equal(angleDeltaDeg(350, 10), 20));
check("bearingTo north/east", () => {
  assert.equal(Math.round(bearingTo(0, 0, 0, 100)), 0);
  assert.equal(Math.round(bearingTo(0, 0, 100, 0)), 90);
});
check("formatClock", () => { assert.equal(formatClock(125), "02:05"); assert.equal(formatClock(0), "00:00"); });

// Terrain and surfaces.
check("volcano peak is high, sea is flat", () => {
  assert.ok(terrainHeightFt(ISLANDS[1].x, ISLANDS[1].z) > 900);
  assert.equal(terrainHeightFt(100, 100), 0);
});
check("runway surface detected", () => {
  const plane = createPlane({ x: AIRFIELDS[0].x, z: AIRFIELDS[0].z, altFt: 80 });
  assert.equal(groundSurfaceAt(plane).kind, "runway");
  assert.ok(isOverRunway(AIRFIELDS[0], AIRFIELDS[0].x, AIRFIELDS[0].z));
});
check("carrier surface detected", () => {
  const plane = createPlane({ x: CARRIER.x, z: CARRIER.z, altFt: 100 });
  assert.equal(groundSurfaceAt(plane).kind, "carrier");
});

// Flight model behaviour.
check("throttle up gains speed", () => {
  const plane = createPlane({ speedKt: 110, throttle: 0.4, altFt: 2000 });
  const before = plane.speedKt;
  for (let i = 0; i < 240; i++) stepFlight(plane, { throttleDelta: 0.6 }, 1 / 60);
  assert.ok(plane.speedKt > before + 15, `speed ${plane.speedKt}`);
});
check("pulling up climbs then bleeds speed", () => {
  const plane = createPlane({ speedKt: 160, throttle: 0.6, altFt: 2000 });
  for (let i = 0; i < 180; i++) stepFlight(plane, { pitch: 1 }, 1 / 60);
  assert.ok(plane.altFt > 2000);
  assert.ok(plane.speedKt < 160);
});
check("bank turns the aircraft", () => {
  const plane = createPlane({ heading: 0, speedKt: 140, altFt: 2000 });
  for (let i = 0; i < 180; i++) stepFlight(plane, { roll: 1 }, 1 / 60);
  assert.ok(angleDeltaDeg(0, plane.heading) > 25, `heading ${plane.heading}`);
});
check("slow flight stalls and sinks", () => {
  const plane = createPlane({ speedKt: 52, throttle: 0.15, altFt: 2000 });
  for (let i = 0; i < 120; i++) stepFlight(plane, { pitch: 0.8 }, 1 / 60);
  assert.ok(plane.stalled);
  assert.ok(plane.verticalFpm < -300);
});
check("fuel burns with throttle", () => {
  const plane = createPlane({ fuel: 50, throttle: 1, altFt: 2000, speedKt: 160 });
  for (let i = 0; i < 600; i++) stepFlight(plane, {}, 1 / 60);
  assert.ok(plane.fuel < 50 - 5, `fuel ${plane.fuel}`);
});
check("wind drifts the ground track", () => {
  const calm = createPlane({ x: 5000, z: 5000, heading: 0, speedKt: 140, altFt: 2000, windKt: 0 });
  const windy = createPlane({ x: 5000, z: 5000, heading: 0, speedKt: 140, altFt: 2000, windKt: 30, windFromDeg: 270 });
  for (let i = 0; i < 300; i++) { stepFlight(calm, {}, 1 / 60); stepFlight(windy, {}, 1 / 60); }
  assert.ok(windy.x > calm.x + 60, `drift ${windy.x - calm.x}`);
});
check("aircraft stays on the chart", () => {
  const plane = createPlane({ x: 14600, z: 14600, heading: 45, speedKt: 200, altFt: 2000 });
  for (let i = 0; i < 600; i++) stepFlight(plane, {}, 1 / 60);
  assert.ok(plane.x <= 14750 && plane.z <= 14750);
});

// Landing grades and traps.
check("smooth landing grade", () => assert.equal(landingGrade(-220, 88, 4).grade, "SMOOTH"));
check("firm landing grade", () => assert.equal(landingGrade(-650, 102, 8).grade, "FIRM"));
check("hard landing damages hull", () => {
  const g = landingGrade(-1050, 126, 10);
  assert.equal(g.grade, "HARD"); assert.ok(g.hullDamage > 0);
});
check("crash grade on huge sink", () => assert.equal(landingGrade(-2100, 150, 0).grade, "CRASH"));
check("carrier trap at the wires", () => {
  const r = (CARRIER.heading * Math.PI) / 180;
  const plane = createPlane({
    x: CARRIER.x - Math.sin(r) * CARRIER.length * 0.18,
    z: CARRIER.z - Math.cos(r) * CARRIER.length * 0.18, altFt: 99 });
  assert.equal(carrierTrapQuality(plane).grade, "PERFECT TRAP");
});
check("gentle runway touchdown keeps hull", () => {
  const field = AIRFIELDS[0];
  const plane = createPlane({ x: field.x, z: field.z, altFt: field.elevFt + 42,
    heading: field.heading, speedKt: 86, throttle: 0.3 });
  plane.verticalFpm = -240;
  for (let i = 0; i < 900 && !plane.onGround; i++) stepFlight(plane, { pitch: -0.12 }, 1 / 60);
  assert.ok(plane.onGround);
  assert.ok(plane.hull >= 90, `hull ${plane.hull}`);
});

// Rings and drops.
check("bullseye ring pass", () => {
  const ring = ALL_RINGS[0];
  const quality = ringPassQuality(ring, { x: ring.x, z: ring.z, altFt: ring.altFt });
  assert.equal(quality.grade, "BULLSEYE");
});
check("far plane misses ring", () => {
  const ring = ALL_RINGS[0];
  assert.equal(ringPassQuality(ring, { x: ring.x + 3000, z: ring.z, altFt: ring.altFt }), null);
});
check("drop lands ahead of the plane", () => {
  const plane = createPlane({ x: 5000, z: 5000, heading: 0, speedKt: 120, altFt: 900 });
  const outcome = simulateDrop(plane, { x: 5000, z: 5600, altFt: 0, radius: 400 });
  assert.ok(outcome.landZ > 5000);
  assert.ok(outcome.points > 0, `miss ${outcome.missUnits}`);
});
check("drop aim point matches simulation", () => {
  const plane = createPlane({ x: 5000, z: 5000, heading: 90, speedKt: 130, altFt: 800 });
  const aim = dropAimPoint(plane, 0);
  const outcome = simulateDrop(plane, { x: aim.x, z: aim.z, altFt: 0, radius: 300 });
  assert.equal(outcome.grade, "ON THE MARK");
});
check("water drop grades", () => {
  const plane = createPlane({ x: 5000, z: 5000, heading: 0, speedKt: 100, altFt: 600 });
  const aim = dropAimPoint(plane, 0);
  const outcome = simulateDrop(plane, { x: aim.x, z: aim.z, altFt: 0, radius: 400 }, "water");
  assert.equal(outcome.grade, "FIRE DROWNED");
});

// Missions, combo, medals.
check("every sortie builds objectives", () => {
  for (const sortie of SORTIES) assert.ok(buildObjectives(sortie).length >= 1, sortie.id);
});
check("dawn post has 18 ring objectives", () =>
  assert.equal(buildObjectives(SORTIES[0]).length, 18));
check("carrier sortie ends with a landing", () => {
  const objectives = buildObjectives(SORTIES[6]);
  assert.equal(objectives[objectives.length - 1].type, "land");
  assert.equal(objectives[objectives.length - 1].field.id, "carrier");
});
check("combo chains and breaks", () => {
  const score = createScoreState();
  awardPoints(score, 500, "bullseye"); awardPoints(score, 500, "bullseye");
  assert.ok(score.combo >= 3);
  assert.ok(score.points > 1000);
  breakCombo(score); assert.equal(score.combo, 1);
});
check("medal thresholds", () => {
  assert.equal(medalFor(9000, 200, 170, 95).medal, "S");
  assert.equal(medalFor(1000, 200, 320, 40).medal, "C");
  assert.ok(medalFor(5000, 200, 150, 90).timeBonus > 0);
});

// Camera projection sanity.
check("point ahead projects near centre", () => {
  const camera = createCamera(1280, 800);
  const plane = createPlane({ x: 5000, z: 5000, heading: 0, altFt: 1000 });
  const p = projectPoint(camera, plane, "chase", 5000, 6500, 1000);
  assert.ok(p && Math.abs(p.x - 640) < 60);
});
check("point behind is culled", () => {
  const camera = createCamera(1280, 800);
  const plane = createPlane({ x: 5000, z: 5000, heading: 0, altFt: 1000 });
  assert.equal(projectPoint(camera, plane, "cockpit", 5000, 3500, 1000), null);
});

console.log(`\n${passed} assertions passed`);
