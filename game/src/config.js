// TIDELINE POST — shared constants, palette and deterministic random helpers.
// Golden-hour archipelago: bright teal sea, amber sky, legible instruments.
export const GAME_TITLE = "TIDELINE POST";
export const GAME_TAGLINE = "Island mail, rescue and carrier traps over the Tideline Archipelago";
export const WORLD_SIZE = 15000;          // world units, square chart
export const SEA_LEVEL_FT = 0;
export const MAX_ALTITUDE_FT = 6500;
export const STALL_SPEED_KT = 62;
export const CRUISE_SPEED_KT = 148;
export const MAX_SPEED_KT = 218;
export const FUEL_CAPACITY = 100;
export const HULL_CAPACITY = 100;
export const DEFAULT_SEED = 20261220;

export const PALETTE = {
  skyTop: "#2e7fb8", skyMid: "#79c4d8", skyLow: "#f7c873", horizon: "#ffe3a3",
  sun: "#fff3b0", sunCore: "#ffffff",
  seaDeep: "#0d5f7a", seaMid: "#12809b", seaShallow: "#35b6b2", foam: "#eafff7",
  sand: "#f2d492", grass: "#4da35c", jungle: "#2e7d46", pine: "#256b4a",
  rock: "#8a7a68", snow: "#ffffff", lava: "#e4572e", desert: "#e8b96a",
  ink: "#10222e", panel: "rgba(9,32,44,0.82)", panelEdge: "rgba(160,235,255,0.55)",
  gold: "#ffc93c", amber: "#ff9f2e", teal: "#2ee6c8", red: "#ff5a4e",
  cream: "#fff7e0", muted: "#b9d9e2", planeBody: "#f4f1e6", planeTrim: "#d94f30",
  planeStripe: "#146b7d",
};

export const NIGHT_PALETTE = {
  skyTop: "#07142e", skyMid: "#12325c", skyLow: "#31517d", horizon: "#7d94b8",
  seaDeep: "#06283d", seaMid: "#0a3d59", seaShallow: "#14607e",
};
export const STORM_PALETTE = {
  skyTop: "#3d5a6b", skyMid: "#6f8d99", skyLow: "#b8c4bd", horizon: "#d8dfd2",
  seaDeep: "#14424f", seaMid: "#1d5d6b", seaShallow: "#2f7f87",
};

// mulberry32: tiny deterministic PRNG so every chart, cloud and whitecap is seeded.
export function makeRng(seed = DEFAULT_SEED) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function seededRange(rng, low, high) { return low + rng() * (high - low); }
export function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapDegrees(deg) { return ((deg % 360) + 360) % 360; }
export function angleDeltaDeg(from, to) {
  let d = wrapDegrees(to - from);
  if (d > 180) d -= 360;
  return d;
}
export function headingVector(headingDeg) {
  const r = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(r), z: Math.cos(r) };   // 0 = north (+z), 90 = east (+x)
}
export function bearingTo(fromX, fromZ, toX, toZ) {
  return wrapDegrees((Math.atan2(toX - fromX, toZ - fromZ) * 180) / Math.PI);
}
export function distance2d(ax, az, bx, bz) { return Math.hypot(bx - ax, bz - az); }
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
export function formatHeading(deg) { return String(Math.round(wrapDegrees(deg))).padStart(3, "0"); }
export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
export function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
}
export function label(ctx, text, x, y, size, color = PALETTE.cream, align = "left", weight = 800) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}
