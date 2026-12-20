// Screenshot staging (?shot=flight|cockpit|missions|debrief): real game
// states frozen mid-action — ring ahead, carrier on final, quantified
// mission board, medal debrief — so screenshots are honest renders.
import { buildObjectives, sortieById } from "./missions.js";
import { CARRIER } from "./world-islands.js";
import { headingVector } from "./config.js";

function behind(point, headingDeg, distance, altFt) {
  const fwd = headingVector(headingDeg);
  return { x: point.x - fwd.x * distance, z: point.z - fwd.z * distance,
    altFt, heading: headingDeg };
}

export function stagedSetup(shot) {
  if (shot === "flight") {
    const sortie = sortieById("dawn-post");
    const objectives = buildObjectives(sortie);
    const ring = objectives[7].ring;
    return { mode: "fly", sortie, view: "chase", objectiveIndex: 7, elapsed: 74,
      plane: { ...behind(ring, ring.heading, 1150, ring.altFt - 30),
        speedKt: 148, throttle: 0.78, fuel: 78, hull: 92, rollDeg: 14, pitchDeg: 4 },
      score: { points: 8450, combo: 4, bestCombo: 4, ringsHit: 7, bullseyes: 3, drops: 0 },
      flash: { text: "BULLSEYE +2000", sub: "Combo ×4.0 — next ring ahead", ttl: 2, colour: "#ffc93c" } };
  }
  if (shot === "cockpit") {
    const sortie = sortieById("carrier");
    return { mode: "fly", sortie, view: "cockpit", objectiveIndex: 4, elapsed: 88,
      plane: { ...behind(CARRIER, CARRIER.heading, 1750, 360),
        speedKt: 94, throttle: 0.52, fuel: 64, hull: 96, rollDeg: -3, pitchDeg: -2 },
      score: { points: 5200, combo: 2.5, bestCombo: 3, ringsHit: 4, bullseyes: 1, drops: 0 },
      flash: { text: "ON FINAL — CSV TIDELINE", sub: "Trap the wire · 94 kt · deck ahead", ttl: 2, colour: "#2ee6c8" } };
  }
  if (shot === "missions") {
    return { mode: "menu", selected: 0,
      medals: { "dawn-post": "S", cargo: "A", fire: "B", rescue: "A" } };
  }
  if (shot === "debrief") {
    const trace = [];
    for (let i = 0; i < 90; i++) {
      const t = i / 89;
      trace.push({ altFt: 240 + Math.sin(t * Math.PI) * 1750 + Math.sin(t * 22) * 90,
        speedKt: 96 + Math.sin(t * Math.PI * 0.9) * 62 + Math.cos(t * 17) * 7 });
    }
    return { mode: "debrief", result: {
      sortie: sortieById("dawn-post"), medal: "S", total: 12480, points: 9850,
      timeBonus: 1260, hullBonus: 368, elapsed: 164, ringsHit: 18, bullseyes: 7,
      drops: 0, bestCombo: 6.5, fuel: 61, hull: 92,
      landingLabel: "Smooth as poured honey", objectivesDone: 18, objectivesTotal: 18,
      headline: "The dawn mail beat the tide home.", trace } };
  }
  return null;
}
export const SHOT_NAMES = ["flight", "cockpit", "missions", "debrief"];
