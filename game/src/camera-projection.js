// Pseudo-3D camera: world points (x east, z north, altFt) projected through
// the aircraft's heading and pitch. Chase sits behind and above the plane;
// cockpit sits at the pilot's eyes. Both share one projection so the world
// never jumps when the view toggles.
import { clamp } from "./config.js";

export function createCamera(width, height) {
  return { width, height, focal: height * 0.92, horizonY: height * 0.46 };
}

// Returns screen point plus forward distance, or null when behind the camera.
export function projectPoint(camera, plane, view, wx, wz, altFt) {
  const headingRad = (plane.heading * Math.PI) / 180;
  const fx = Math.sin(headingRad), fz = Math.cos(headingRad);
  const rx = Math.cos(headingRad), rz = -Math.sin(headingRad);
  let camX = plane.x, camZ = plane.z, camAlt = plane.altFt + 55;
  if (view === "chase") {
    camX -= fx * 430; camZ -= fz * 430; camAlt = plane.altFt + 215;
  }
  const dx = wx - camX, dz = wz - camZ;
  const forward = dx * fx + dz * fz;
  const right = dx * rx + dz * rz;
  if (forward < 60) return null;
  const pitchLift = Math.tan(((plane.pitchDeg ?? 0) * Math.PI) / 180) * camera.focal * 0.55;
  const rollRad = ((plane.rollDeg ?? 0) * Math.PI) / 180;
  let sx = camera.width / 2 + (right / forward) * camera.focal;
  let sy = camera.horizonY + pitchLift - ((altFt - camAlt) / forward) * camera.focal;
  // Banking tilts the whole world a little around screen centre.
  const cx = camera.width / 2, cy = camera.horizonY;
  const tilt = -rollRad * 0.42;
  const ox = sx - cx, oy = sy - cy;
  sx = cx + ox * Math.cos(tilt) - oy * Math.sin(tilt);
  sy = cy + ox * Math.sin(tilt) + oy * Math.cos(tilt);
  const scale = camera.focal / forward;
  return { x: sx, y: sy, forward, right, scale,
    onScreen: sx > -260 && sx < camera.width + 260 && sy > -260 && sy < camera.height + 260 };
}

export function projectPolygon(camera, plane, view, points) {
  const projected = [];
  for (const p of points) {
    const q = projectPoint(camera, plane, view, p.x, p.z, p.altFt ?? 0);
    if (!q) return null;
    projected.push(q);
  }
  return projected;
}

export function drawProjectedPolygon(ctx, projected, fill, stroke = null, lineWidth = 1) {
  if (!projected || projected.length < 3) return false;
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  for (let i = 1; i < projected.length; i++) ctx.lineTo(projected[i].x, projected[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  return true;
}

// Distance haze: far islands melt toward the horizon colour.
export function hazeColour(hex, forward, horizonHex = "#ffe3a3") {
  const t = clamp((forward - 2600) / 9500, 0, 0.78);
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = parse(hex), b = parse(horizonHex);
  const mixed = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}
export function fogAlpha(forward) { return clamp(1 - forward / 14000, 0.25, 1); }
