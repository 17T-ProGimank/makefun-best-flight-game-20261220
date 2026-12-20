// Seven sorties plus free flight. Each sortie is a chain of objectives:
// rings, drops, a low rescue pass, or a landing that must be earned.
import { routeById } from "./routes-rings.js";
import { ISLANDS, AIRFIELDS, CARRIER } from "./world-islands.js";
import { clamp } from "./config.js";

export const SORTIES = [
  { id: "dawn-post", kind: "rings", name: "1 · Dawn Post Run", routeId: "dawn-post",
    brief: "Thread 18 gold rings from Port Tideline to Lantern Atoll.",
    detail: "18 rings · par 3:30 · bullseyes chain your combo", parSeconds: 210,
    spawn: { x: 2350, z: 2050, altFt: 1050, heading: 48 }, sky: "dawn" },
  { id: "cargo", kind: "cargo", name: "2 · Cargo for Kestrel", routeId: "saffron",
    brief: "Fly 8 rings, then drop mail crates on two island targets.",
    detail: "8 rings + 2 cargo drops · SPACE to drop · par 3:00", parSeconds: 180,
    spawn: { x: 6500, z: 2200, altFt: 1200, heading: 82 }, sky: "day" },
  { id: "fire", kind: "fire", name: "3 · Ember Peak Fire Watch", routeId: "cinder",
    brief: "Scoop low over the sea, then drown the fire on Ember Peak.",
    detail: "6 rings + 2 water drops on the fire · par 2:45", parSeconds: 165,
    spawn: { x: 4100, z: 1700, altFt: 1500, heading: 62 }, sky: "day" },
  { id: "rescue", kind: "rescue", name: "4 · Storm Rescue", routeId: "papaya",
    brief: "Gusts and rain. Find the raft, pass low and slow, then land.",
    detail: "5 rings + low rescue pass + Brine landing · par 3:15", parSeconds: 195,
    spawn: { x: 7000, z: 6900, altFt: 950, heading: 118 }, sky: "storm" },
  { id: "night-mail", kind: "night", name: "5 · Night Mail", routeId: "brine",
    brief: "Lit rings over dark water, then a lamp-lit runway landing.",
    detail: "10 lit rings + night landing at Brine · par 3:00", parSeconds: 180,
    spawn: { x: 3500, z: 10300, altFt: 1150, heading: 96 }, sky: "night" },
  { id: "frost-landing", kind: "landing", name: "6 · Frostmere Canyon Landing", routeId: "frost",
    brief: "Climb the Frostmere route and grease it onto North Post Field.",
    detail: "8 rings + graded canyon landing · par 3:20", parSeconds: 200,
    spawn: { x: 11300, z: 5200, altFt: 1900, heading: 24 }, sky: "day" },
  { id: "carrier", kind: "carrier", name: "7 · Carrier Trap", routeId: "saffron",
    brief: "Final approach to CSV Tideline. Catch the wire, keep the hull.",
    detail: "4 approach rings + arrestor trap · par 2:20", parSeconds: 140,
    spawn: { x: 14500, z: 14250, altFt: 980, heading: 205 }, sky: "dawn" },
  { id: "free", kind: "free", name: "Free Flight — Whole Chart", routeId: null,
    brief: "All 20 islands, 84 rings, 4 airfields and the carrier. No clock.",
    detail: "Explore · every ring scores · land anywhere", parSeconds: 0,
    spawn: { x: 3000, z: 1750, altFt: 1250, heading: 40 }, sky: "day" },
];

export function sortieById(id) { return SORTIES.find((s) => s.id === id) ?? SORTIES[0]; }

const DROP_TARGETS = {
  cargo: [
    { x: ISLANDS[2].x + 120, z: ISLANDS[2].z - 60, altFt: 120, radius: 360, label: "Kestrel Cay mail target" },
    { x: ISLANDS[3].x - 140, z: ISLANDS[3].z + 90, altFt: 140, radius: 380, label: "Saffron Dunes mail target" },
  ],
  fire: [
    { x: ISLANDS[1].x, z: ISLANDS[1].z, altFt: 1500, radius: 430, label: "Ember Peak fire" },
    { x: ISLANDS[1].x + 260, z: ISLANDS[1].z - 190, altFt: 1250, radius: 400, label: "Ember flank fire" },
  ],
};
export const RESCUE_RAFT = { x: 10150, z: 7350, altFt: 0, radius: 420, label: "Life raft — pass below 350 ft" };

export function buildObjectives(sortie) {
  const route = sortie.routeId ? routeById(sortie.routeId) : null;
  const ringSlice = (count, fromEnd = false) => {
    if (!route) return [];
    const rings = fromEnd ? route.rings.slice(-count) : route.rings.slice(0, count);
    return rings.map((ring, i) => ({
      type: "ring", ring, label: `Ring ${i + 1}/${count} — ${route.name}`,
    }));
  };
  switch (sortie.kind) {
    case "rings": return ringSlice(18);
    case "cargo": return [...ringSlice(8),
      ...DROP_TARGETS.cargo.map((t) => ({ type: "drop", dropKind: "cargo", target: t, label: `Drop cargo: ${t.label}` }))];
    case "fire": return [...ringSlice(6),
      ...DROP_TARGETS.fire.map((t) => ({ type: "drop", dropKind: "water", target: t, label: `Water drop: ${t.label}` }))];
    case "rescue": return [...ringSlice(5),
      { type: "rescue", target: RESCUE_RAFT, label: RESCUE_RAFT.label, holdSeconds: 3 },
      { type: "land", field: AIRFIELDS[2], label: "Land at Brine Market Field" }];
    case "night": return [...ringSlice(10),
      { type: "land", field: AIRFIELDS[2], label: "Night landing — Brine Market Field" }];
    case "landing": return [...ringSlice(8),
      { type: "land", field: AIRFIELDS[3], label: "Land at North Post Field" }];
    case "carrier": return [
      ...[0, 1, 2, 3].map((i) => {
        const back = 2600 - i * 620;
        const r = (CARRIER.heading * Math.PI) / 180;
        return { type: "ring", label: `Approach gate ${i + 1}/4 — carrier final`,
          ring: { x: CARRIER.x - Math.sin(r) * back, z: CARRIER.z - Math.cos(r) * back,
            altFt: 760 - i * 150, heading: CARRIER.heading, radiusFt: 300 } };
      }),
      { type: "land", field: CARRIER, label: "Trap the wire — CSV Tideline deck" }];
    default: return [{ type: "free", label: "Free flight — chase any of the 84 rings" }];
  }
}

// Combo chains: clean flying multiplies, sloppy flying resets to x1.
export function createScoreState() {
  return { points: 0, combo: 1, bestCombo: 1, ringsHit: 0, bullseyes: 0,
    drops: 0, events: [] };
}
export function awardPoints(score, basePoints, quality = "clean", labelText = "") {
  const multiplier = quality === "bullseye" ? Math.min(8, score.combo + 1)
    : quality === "clean" ? Math.min(8, score.combo + 0.5)
    : quality === "graze" ? score.combo : 1;
  score.combo = multiplier;
  score.bestCombo = Math.max(score.bestCombo, score.combo);
  const earned = Math.round(basePoints * score.combo);
  score.points += earned;
  score.events.push({ label: labelText, points: earned, combo: score.combo });
  return earned;
}
export function breakCombo(score) { score.combo = 1; }

export function medalFor(points, parSeconds, elapsedSeconds, hull) {
  const timeBonus = parSeconds > 0 ? clamp((parSeconds - elapsedSeconds) * 6, -900, 1500) : 0;
  const total = points + timeBonus + Math.round(hull * 4);
  let medal = "C";
  if (total >= 9500) medal = "S";
  else if (total >= 6800) medal = "A";
  else if (total >= 4200) medal = "B";
  return { medal, total, timeBonus: Math.round(timeBonus), hullBonus: Math.round(hull * 4) };
}
export const MEDAL_COLOURS = { S: "#ffc93c", A: "#2ee6c8", B: "#7cc7ff", C: "#d8b48a" };
