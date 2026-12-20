// Six mail routes threading the archipelago: 84 target rings in total.
// Rings are placed on smooth arcs between islands so a route reads as a line
// of gold hoops over the sea, each with a heading the pilot must honour.
import { ISLANDS } from "./world-islands.js";
import { bearingTo, lerp } from "./config.js";

const ROUTE_DEFS = [
  { id: "dawn-post", name: "Dawn Post Run", from: 0, via: [1, 2, 6], to: 7, rings: 18, baseAlt: 950 },
  { id: "saffron", name: "Saffron Crossing", from: 2, via: [3, 4, 8], to: 9, rings: 16, baseAlt: 1150 },
  { id: "cinder", name: "Cinder Sisters Loop", from: 5, via: [6, 11, 10], to: 15, rings: 14, baseAlt: 1400 },
  { id: "papaya", name: "Papaya Steps", from: 7, via: [12, 17, 13], to: 18, rings: 12, baseAlt: 900 },
  { id: "frost", name: "Frostmere Climb", from: 9, via: [14, 18, 17], to: 19, rings: 12, baseAlt: 1750 },
  { id: "brine", name: "Brine Market Circuit", from: 15, via: [16, 12, 11], to: 5, rings: 12, baseAlt: 1050 },
];

function routeWaypoints(def) {
  return [def.from, ...def.via, def.to].map((i) => ISLANDS[i]);
}

// Sample `count` evenly spaced points along the waypoint polyline, bowing
// each leg sideways and breathing in altitude so rings demand real flying.
function sampleRoute(def) {
  const pts = routeWaypoints(def);
  const legs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    legs.push({ a: pts[i], b: pts[i + 1], len, start: total });
    total += len;
  }
  const rings = [];
  for (let n = 0; n < def.rings; n++) {
    const dist = ((n + 0.5) / def.rings) * total;
    const leg = legs.find((l) => dist <= l.start + l.len) || legs[legs.length - 1];
    const t = (dist - leg.start) / leg.len;
    const bow = Math.sin(t * Math.PI) * 420 * (n % 2 === 0 ? 1 : -1);
    const heading = bearingTo(leg.a.x, leg.a.z, leg.b.x, leg.b.z);
    const sideX = Math.cos((heading * Math.PI) / 180);
    const sideZ = -Math.sin((heading * Math.PI) / 180);
    rings.push({
      routeId: def.id, indexInRoute: n,
      x: lerp(leg.a.x, leg.b.x, t) + sideX * bow,
      z: lerp(leg.a.z, leg.b.z, t) + sideZ * bow,
      altFt: def.baseAlt + Math.sin(n * 1.7) * 320 + (n % 3) * 90,
      heading, radiusFt: 260,
    });
  }
  return rings;
}

export const ROUTES = ROUTE_DEFS.map((def) => ({ ...def, rings: sampleRoute(def) }));
export const ALL_RINGS = ROUTES.flatMap((route) =>
  route.rings.map((ring, i) => ({ ...ring, globalIndex: 0, routeName: route.name, seq: i })));
ALL_RINGS.forEach((ring, i) => { ring.globalIndex = i; });

export function routeById(id) { return ROUTES.find((r) => r.id === id); }
export function ringCount() { return ALL_RINGS.length; }

// A ring counts when the aircraft crosses its disc: close in plan view,
// close in altitude, and travelling roughly through the hoop.
export function ringPassQuality(ring, plane) {
  const plan = Math.hypot(plane.x - ring.x, plane.z - ring.z);
  const vert = Math.abs(plane.altFt - ring.altFt);
  if (plan > ring.radiusFt || vert > ring.radiusFt) return null;
  const offCentre = Math.hypot(plan, vert) / ring.radiusFt;
  if (offCentre > 1) return null;
  if (offCentre < 0.32) return { grade: "BULLSEYE", points: 500, offCentre };
  if (offCentre < 0.62) return { grade: "CLEAN", points: 320, offCentre };
  return { grade: "GRAZED", points: 160, offCentre };
}
