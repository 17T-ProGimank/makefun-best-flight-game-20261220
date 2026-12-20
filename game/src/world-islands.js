// The Tideline Archipelago: 20 named islands, 4 airfields and one carrier.
// Coastlines are deterministic blobs so the chart, minimap and 3D view agree.
import { makeRng, seededRange, clamp } from "./config.js";

// type drives terrain colours and props: volcanic | jungle | desert | snowcap | port | atoll
const ISLAND_ROWS = [
  ["Port Tideline", 3000, 3000, 980, 420, "port"],
  ["Ember Peak", 5200, 2400, 900, 1750, "volcanic"],
  ["Kestrel Cay", 7200, 3000, 620, 300, "jungle"],
  ["Saffron Dunes", 9400, 2600, 860, 380, "desert"],
  ["Gullwatch", 11600, 3200, 700, 520, "port"],
  ["Verdant Maw", 2600, 5600, 880, 900, "jungle"],
  ["Cinder Sisters", 5000, 5400, 760, 1250, "volcanic"],
  ["Lantern Atoll", 7400, 5800, 950, 180, "atoll"],
  ["Bracken Isle", 9800, 5600, 820, 760, "jungle"],
  ["Frostmere", 12200, 6000, 900, 1500, "snowcap"],
  ["Marrow Reef", 3400, 8400, 640, 260, "atoll"],
  ["Hollow Crown", 5800, 8600, 940, 1450, "volcanic"],
  ["Papaya Steps", 8200, 8400, 780, 640, "jungle"],
  ["Saltpan", 10600, 8800, 840, 320, "desert"],
  ["Widow's Tooth", 12800, 9000, 560, 1100, "snowcap"],
  ["Brine Market", 4200, 11400, 860, 480, "port"],
  ["Alder Reach", 6800, 11600, 900, 820, "jungle"],
  ["Glasswater", 9200, 11400, 720, 240, "atoll"],
  ["Storm Lantern", 11400, 11800, 680, 980, "volcanic"],
  ["North Post", 7600, 13400, 820, 700, "snowcap"],
];

function buildCoastline(island, rng) {
  const points = [];
  const lobes = 3 + Math.floor(rng() * 3);
  const phase = rng() * Math.PI * 2;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const wobble = 1 + 0.16 * Math.sin(a * lobes + phase) + seededRange(rng, -0.07, 0.07);
    points.push({
      x: island.x + Math.sin(a) * island.radius * wobble,
      z: island.z + Math.cos(a) * island.radius * 0.82 * wobble,
    });
  }
  return points;
}

function buildProps(island, rng) {
  const trees = [], buildings = [], rocks = [];
  const treeCount = island.type === "jungle" ? 46 : island.type === "desert" ? 6 : 24;
  for (let i = 0; i < treeCount; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * island.radius * 0.72;
    trees.push({ x: island.x + Math.sin(a) * d, z: island.z + Math.cos(a) * d * 0.82,
      h: seededRange(rng, 55, 130), hue: rng() });
  }
  if (island.type === "port") {
    for (let i = 0; i < 22; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * island.radius * 0.55;
      buildings.push({ x: island.x + Math.sin(a) * d, z: island.z + Math.cos(a) * d * 0.8,
        w: seededRange(rng, 45, 95), h: seededRange(rng, 60, 230), tone: rng() });
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, d = island.radius * seededRange(rng, 0.8, 1.02);
    rocks.push({ x: island.x + Math.sin(a) * d, z: island.z + Math.cos(a) * d * 0.82,
      h: seededRange(rng, 30, 90) });
  }
  return { trees, buildings, rocks, lighthouse: island.type === "port" || island.type === "atoll" };
}

export const ISLANDS = ISLAND_ROWS.map(([name, x, z, radius, peakFt, type], index) => {
  const island = { id: index, name, x, z, radius, peakFt, type };
  const rng = makeRng(9100 + index * 137);
  island.coast = buildCoastline(island, rng);
  Object.assign(island, buildProps(island, rng));
  return island;
});

export const AIRFIELDS = [
  { id: "tideline", name: "Port Tideline Field", island: 0, x: 3000, z: 3050, heading: 40, length: 1150, width: 130, elevFt: 60 },
  { id: "gullwatch", name: "Gullwatch Strip", island: 4, x: 11600, z: 3250, heading: 95, length: 1000, width: 115, elevFt: 90 },
  { id: "brine", name: "Brine Market Field", island: 15, x: 4200, z: 11450, heading: 160, length: 1080, width: 120, elevFt: 70 },
  { id: "northpost", name: "North Post Field", island: 19, x: 7600, z: 13450, heading: 10, length: 980, width: 110, elevFt: 160 },
];

export const CARRIER = {
  id: "carrier", name: "CSV Tideline (carrier)", x: 13200, z: 12400,
  heading: 205, length: 1250, width: 210, elevFt: 85, deckAltFt: 85,
};

export function islandByName(name) { return ISLANDS.find((i) => i.name === name); }

// Smooth cone height so low flight over a peak is a real decision.
export function terrainHeightFt(x, z) {
  let best = 0;
  for (const island of ISLANDS) {
    const dx = (x - island.x) / island.radius;
    const dz = (z - island.z) / (island.radius * 0.82);
    const d = Math.hypot(dx, dz);
    if (d < 1) best = Math.max(best, island.peakFt * Math.pow(1 - d, 1.35));
  }
  for (const field of AIRFIELDS) {
    const d = Math.hypot(x - field.x, z - field.z);
    if (d < field.length * 0.62) best = Math.min(best, field.elevFt + 12);
  }
  return best;
}
export function nearestIsland(x, z) {
  let best = null, bestD = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z) - island.radius;
    if (d < bestD) { bestD = d; best = island; }
  }
  return { island: best, shoreDistance: bestD };
}
export function runwayCorners(field) {
  const r = (field.heading * Math.PI) / 180;
  const fx = Math.sin(r), fz = Math.cos(r), rx = Math.cos(r), rz = -Math.sin(r);
  const hl = field.length / 2, hw = field.width / 2;
  return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([along, side]) => ({
    x: field.x + fx * along + rx * side,
    z: field.z + fz * along + rz * side,
    altFt: field.elevFt,
  }));
}
export function alongRunway(field, x, z) {
  const r = (field.heading * Math.PI) / 180;
  const dx = x - field.x, dz = z - field.z;
  return {
    along: dx * Math.sin(r) + dz * Math.cos(r),
    side: dx * Math.cos(r) - dz * Math.sin(r),
  };
}
export function isOverRunway(field, x, z, margin = 0) {
  const p = alongRunway(field, x, z);
  return Math.abs(p.along) <= field.length / 2 + margin &&
         Math.abs(p.side) <= field.width / 2 + margin;
}
export const WORLD_COUNTS = {
  islands: ISLANDS.length,
  airfields: AIRFIELDS.length,
  carriers: 1,
  trees: ISLANDS.reduce((n, i) => n + i.trees.length, 0),
  buildings: ISLANDS.reduce((n, i) => n + i.buildings.length, 0),
};
export function clampToChart(x, z) {
  return { x: clamp(x, 300, 14700), z: clamp(z, 300, 14700) };
}
