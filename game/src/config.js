// ============================================================================
// TIDELINE POST — Golden-Hour Island Mail · config.js
// The archipelago, the sorties, and the shared vocabulary. Pure data plus
// tiny pure helpers: no DOM, no network, no Math.random. Every other builder
// (renderer, HUD, audio, main loop) reads the world from here.
//
// Coordinates: world 12000 x 9000 units, x east, y south. Heading is radians,
// 0 = north, clockwise like a compass card: dx = sin(h), dy = -cos(h).
// Altitude is feet, airspeed knots, vertical speed feet/minute — how real
// light-aircraft panels read, so the HUD shows numbers without conversion.
// ============================================================================

/** Size of the playable world, in world units. */
export const WORLD = { w: 12000, h: 9000 };

// The archipelago: twenty islands in three loose bands (southern mail route,
// middle chain, cold northern rim). `r` = radius in world units, `h` = summit
// height in feet (the flight model turns it into a smooth hill), `pop` =
// flavour for postmark labels. Four islands have airfields (landings pay
// full points there, and on the carrier); two have lighthouses.
export const ISLANDS = [
  { id: 'port-tideline',   name: 'Port Tideline',   x: 1800,  y: 6800, r: 900, h: 220, pop: 2400, airfield: true,  lighthouse: false },
  { id: 'gullrest',        name: 'Gullrest',        x: 3200,  y: 5900, r: 650, h: 160, pop: 310,  airfield: false, lighthouse: false },
  { id: 'amber-cay',       name: 'Amber Cay',       x: 4600,  y: 6400, r: 750, h: 260, pop: 1180, airfield: true,  lighthouse: false },
  { id: 'saffron-shoal',   name: 'Saffron Shoal',   x: 5900,  y: 5600, r: 600, h: 140, pop: 185,  airfield: false, lighthouse: false },
  { id: 'brinewatch',      name: 'Brinewatch',      x: 7200,  y: 6200, r: 850, h: 300, pop: 640,  airfield: false, lighthouse: true  },
  { id: 'kestrel-rock',    name: 'Kestrel Rock',    x: 8500,  y: 5400, r: 620, h: 340, pop: 95,   airfield: false, lighthouse: false },
  { id: 'velvet-atoll',    name: 'Velvet Atoll',    x: 9800,  y: 6000, r: 900, h: 180, pop: 1520, airfield: true,  lighthouse: false },
  { id: 'mother-of-pearl', name: 'Mother-of-Pearl', x: 10800, y: 4800, r: 700, h: 240, pop: 420,  airfield: false, lighthouse: false },
  { id: 'cinder-holm',     name: 'Cinder Holm',     x: 2400,  y: 4600, r: 680, h: 380, pop: 260,  airfield: false, lighthouse: false },
  { id: 'pelican-steps',   name: 'Pelican Steps',   x: 3900,  y: 4100, r: 800, h: 200, pop: 980,  airfield: true,  lighthouse: false },
  { id: 'juniper-isle',    name: 'Juniper Isle',    x: 5400,  y: 4500, r: 720, h: 320, pop: 540,  airfield: false, lighthouse: false },
  { id: 'stormglass',      name: 'Stormglass',      x: 6900,  y: 3900, r: 780, h: 420, pop: 370,  airfield: false, lighthouse: false },
  { id: 'lantern-reef',    name: 'Lantern Reef',    x: 8300,  y: 4300, r: 640, h: 170, pop: 210,  airfield: false, lighthouse: false },
  { id: 'widows-peak',     name: "Widow's Peak",    x: 9600,  y: 3400, r: 760, h: 520, pop: 130,  airfield: false, lighthouse: false },
  { id: 'north-post',      name: 'North Post',      x: 1500,  y: 2800, r: 700, h: 260, pop: 480,  airfield: false, lighthouse: false },
  { id: 'frostmail',       name: 'Frostmail',       x: 3100,  y: 2300, r: 660, h: 300, pop: 350,  airfield: false, lighthouse: false },
  { id: 'canyonmouth',     name: 'Canyonmouth',     x: 4800,  y: 2700, r: 880, h: 460, pop: 720,  airfield: false, lighthouse: false },
  { id: 'emberfall',       name: 'Emberfall',       x: 6400,  y: 2100, r: 700, h: 390, pop: 290,  airfield: false, lighthouse: false },
  { id: 'aurora-reach',    name: 'Aurora Reach',    x: 8100,  y: 2400, r: 820, h: 280, pop: 610,  airfield: false, lighthouse: false },
  { id: 'last-light',      name: 'Last Light',      x: 9900,  y: 1700, r: 900, h: 340, pop: 40,   airfield: false, lighthouse: true  },
];

// Runway headings (rad clockwise from north), laid along each island's long
// axis so an approach on the strip heading feels like the "right" way in.
const RUNWAY_HEADINGS = {
  'port-tideline': 0.9, 'amber-cay': 1.2, 'pelican-steps': 0.6, 'velvet-atoll': 1.4,
};

/** The four landable strips, derived from ISLANDS so they can never drift. */
export const AIRFIELDS = ISLANDS
  .filter((island) => island.airfield)
  .map((island) => ({
    name: island.name, islandId: island.id, x: island.x, y: island.y,
    heading: RUNWAY_HEADINGS[island.id] ?? 0,
  }));

// The mail carrier, anchored in the south-east roads, bow due east. The deck
// is a rotated rectangle (length x width units) at deckAlt feet; the flight
// model treats it as solid ground, which is what makes the trap possible.
export const CARRIER = {
  name: 'CSV Tideline', x: 10200, y: 7200, heading: Math.PI / 2,
  length: 1100, width: 190, deckAlt: 70,
};

// Sorties — the eight jobs on the board. `par` is par time in seconds (beat
// it and leftover seconds become bonus points); `ringCount` sums to 84
// across the board; `toId` is null for the carrier / free flight. `kind`
// drives objective logic: rings/night/rescue = thread the route, cargo/fire
// = drop over the destination, canyon = rings then land, carrier = trap.
export const SORTIES = [
  { id: 'dawn', num: 1, title: 'Dawn Post Run', kind: 'rings', par: 150, ringCount: 14,
    fromId: 'port-tideline', toId: 'velvet-atoll',
    brief: 'First light, full mailbag — thread the dawn rings from Port Tideline to Velvet Atoll before the coffee goes cold.' },
  { id: 'cargo', num: 2, title: 'Cargo Drop', kind: 'cargo', par: 170, ringCount: 10,
    fromId: 'amber-cay', toId: 'juniper-isle',
    brief: 'A crate of lamp oil and wedding cake for Juniper Isle — drop it gentle, the cake has survived worse than you.' },
  { id: 'fire', num: 3, title: 'Fire Watch', kind: 'fire', par: 180, ringCount: 10,
    fromId: 'pelican-steps', toId: 'cinder-holm',
    brief: 'Smoke over Cinder Holm and the bucket is full — douse the treeline before the whole holm goes up like a match.' },
  { id: 'rescue', num: 4, title: 'Storm Rescue', kind: 'rescue', par: 190, ringCount: 10,
    fromId: 'stormglass', toId: 'lantern-reef',
    brief: 'A fishing crew is waving from Lantern Reef as the weather closes in — fly the rings and bring them home.' },
  { id: 'night', num: 5, title: 'Night Mail', kind: 'night', par: 210, ringCount: 14,
    fromId: 'velvet-atoll', toId: 'last-light',
    brief: 'The last letters of the day ride north to Last Light, where the lighthouse is the only streetlamp for a hundred miles.' },
  { id: 'canyon', num: 6, title: 'Canyon Landing', kind: 'canyon', par: 200, ringCount: 12,
    fromId: 'pelican-steps', toId: 'canyonmouth',
    brief: 'Down the ring-line into Canyonmouth, where the strip is a rumour and the walls do the steering for you.' },
  { id: 'carrier', num: 7, title: 'Carrier Trap', kind: 'carrier', par: 160, ringCount: 14,
    fromId: 'brinewatch', toId: null,
    brief: 'Out from Brinewatch to the CSV Tideline — catch the wire on a deck the size of a postage stamp, in a crosswind, for fun.' },
  { id: 'free', num: 8, title: 'Free Flight', kind: 'free', par: 0, ringCount: 0,
    fromId: 'port-tideline', toId: null,
    brief: 'No mail, no clock, no excuses — just you, a full tank, and the best light the archipelago knows how to make.' },
];

// Thermals — columns of rising air the model truly simulates. Six sit over
// sun-baked island slopes, two over warm open-sea currents. `strength` is
// lift in feet/minute at the core, fading toward the rim. The cheapest
// altitude in the game: no fuel, just patience.
export const THERMALS = [
  { x: 4750, y: 6150, r: 520, strength: 850 },   // off Amber Cay's south slope
  { x: 8620, y: 5150, r: 460, strength: 980 },   // Kestrel Rock, raptor country
  { x: 5250, y: 4250, r: 560, strength: 760 },   // Juniper Isle pine thermals
  { x: 9750, y: 3150, r: 480, strength: 1100 },  // Widow's Peak, the big one
  { x: 4650, y: 2450, r: 620, strength: 920 },   // Canyonmouth rim lift
  { x: 7950, y: 2150, r: 540, strength: 700 },   // Aurora Reach, gentle and wide
  { x: 2500, y: 7600, r: 580, strength: 650 },   // open sea, south-west current
  { x: 7000, y: 5000, r: 420, strength: 880 },   // open sea, mid-archipelago
];

// Palette — one golden hour, held still. Sky runs indigo to apricot, the sea
// answers in teal and hammered gold, ink/paper keep the logbook readable.
// Every builder pulls colours from here so ring, roof, and HUD chip all
// belong to the same evening.
export const PALETTE = {
  skyTop: '#2b3a67', skyMid: '#7a5c8e', skyLow: '#f2a65a', sun: '#ffd98a',
  seaDeep: '#14505c', seaLight: '#2e8b8b', sand: '#ecd9a8',
  grass: '#6fae5a', grassDark: '#3f7a44', rock: '#8a6f5c',
  ink: '#26221e', paper: '#f7ecd2', gold: '#e8b33d', cream: '#fff6e0',
  red: '#c8432b', // post-box red: warnings, the mailbag, the flag
};

// --- Helpers: small, pure, shared. If two builders need the same maths, it
// --- lives here exactly once. ----------------------------------------------

/** Clamp v into [a, b]. */
export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

/** Linear interpolation from a to b by t (t is not clamped). */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Wrap an angle into [-PI, PI], so heading differences take the short way. */
export function wrapAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** Straight-line distance between two world points. */
export function dist2d(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * mulberry32 — a tiny deterministic PRNG. Same seed, same stream, on every
 * machine, forever. The ONLY randomness allowed in the game: ring routes,
 * wind, and gusts draw from it, so a flight replays exactly from seed+inputs.
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer with thousands separators: 1234567 -> "1,234,567". */
export function fmtInt(n) {
  const sign = n < 0 ? '-' : '';
  const digits = String(Math.round(Math.abs(n)));
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Heading in whole degrees, 0..359, for the compass tape. */
export function headingDeg(h) {
  const deg = Math.round((h * 180) / Math.PI) % 360;
  return deg < 0 ? deg + 360 : deg;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Nearest eight-point compass label for a heading: 'N', 'NE', 'E', ... */
export function compassPoint(h) {
  return COMPASS_POINTS[Math.round(headingDeg(h) / 45) % 8];
}
