// The world renderer: gradient sky, sun, clouds, animated sea, layered
// islands with towns and lighthouses, runways, the carrier, rings and
// drop targets — all projected through the shared camera.
import { PALETTE, NIGHT_PALETTE, STORM_PALETTE, makeRng, clamp, label } from "./config.js";
import { ISLANDS, AIRFIELDS, CARRIER, runwayCorners } from "./world-islands.js";
import { projectPoint, projectPolygon, drawProjectedPolygon, hazeColour } from "./camera-projection.js";

export function skyFor(sortieSky) {
  if (sortieSky === "night") return { ...PALETTE, ...NIGHT_PALETTE, night: true };
  if (sortieSky === "storm") return { ...PALETTE, ...STORM_PALETTE, storm: true };
  return { ...PALETTE, night: false, storm: false };
}

export function drawSky(ctx, W, H, plane, sky, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, sky.skyTop); grad.addColorStop(0.55, sky.skyMid);
  grad.addColorStop(0.88, sky.skyLow); grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  if (sky.night) drawStars(ctx, W, H, plane);
  if (!sky.storm) drawSun(ctx, W, H, plane, sky);
  drawDistantPeaks(ctx, W, H, plane, sky);
  drawCloudLayer(ctx, W, H, plane, sky, time);
}

function drawStars(ctx, W, H, plane) {
  const rng = makeRng(777);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < 150; i++) {
    const x = ((rng() * W * 2 - plane.heading * 3) % W + W) % W;
    const y = rng() * H * 0.42;
    ctx.globalAlpha = 0.35 + rng() * 0.65;
    ctx.fillRect(x, y, rng() < 0.12 ? 2.6 : 1.5, rng() < 0.12 ? 2.6 : 1.5);
  }
  ctx.globalAlpha = 1;
  // Moon with a soft halo.
  const mx = W * 0.8, my = H * 0.14;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
  halo.addColorStop(0, "rgba(240,248,255,0.85)"); halo.addColorStop(1, "rgba(240,248,255,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, 90, 0, 7); ctx.fill();
  ctx.fillStyle = "#f4f8ff"; ctx.beginPath(); ctx.arc(mx, my, 27, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(180,200,225,0.7)";
  ctx.beginPath(); ctx.arc(mx - 8, my + 5, 6, 0, 7); ctx.arc(mx + 9, my - 7, 4.5, 0, 7); ctx.fill();
}

function drawSun(ctx, W, H, plane, sky) {
  // Sun sits west; it slides across the sky as heading changes.
  const rel = ((258 - plane.heading + 540) % 360) - 180;
  if (Math.abs(rel) > 95) return;
  const x = W / 2 + (rel / 70) * W * 0.55, y = H * 0.30;
  const halo = ctx.createRadialGradient(x, y, 8, x, y, 240);
  halo.addColorStop(0, "rgba(255,243,176,0.95)");
  halo.addColorStop(0.25, "rgba(255,201,60,0.45)");
  halo.addColorStop(1, "rgba(255,201,60,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 240, 0, 7); ctx.fill();
  ctx.fillStyle = sky.sun; ctx.beginPath(); ctx.arc(x, y, 44, 0, 7); ctx.fill();
  ctx.fillStyle = sky.sunCore; ctx.beginPath(); ctx.arc(x, y, 32, 0, 7); ctx.fill();
}

function drawDistantPeaks(ctx, W, H, plane, sky) {
  const horizon = H * 0.46 + Math.tan((plane.pitchDeg * Math.PI) / 180) * H * 0.28;
  ctx.beginPath(); ctx.moveTo(0, horizon + 4);
  for (let x = 0; x <= W; x += 32) {
    const world = x / W * 360 + plane.heading;
    const h = 26 + 44 * Math.abs(Math.sin(world * 0.11)) + 30 * Math.abs(Math.sin(world * 0.031 + 2));
    ctx.lineTo(x, horizon - h * (sky.night ? 0.7 : 1));
  }
  ctx.lineTo(W, horizon + 4); ctx.closePath();
  ctx.fillStyle = sky.night ? "rgba(20,44,78,0.85)" : "rgba(74,116,140,0.55)";
  ctx.fill();
}

const CLOUDS = (() => {
  const rng = makeRng(4242); const list = [];
  for (let i = 0; i < 90; i++) list.push({
    x: rng() * 15000, z: rng() * 15000, altFt: 2600 + rng() * 1900,
    size: 420 + rng() * 720, puffs: 4 + Math.floor(rng() * 4), seed: rng() * 9,
  });
  return list;
})();

function drawCloudLayer(ctx, W, H, plane, sky, time) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const sorted = CLOUDS.map((c) => ({ c, p: projectPoint(camera, plane, "chase", c.x, c.z, c.altFt) }))
    .filter((e) => e.p && e.p.forward < 12000).sort((a, b) => b.p.forward - a.p.forward);
  for (const { c, p } of sorted) {
    const w = c.size * p.scale * 0.55;
    if (w < 14 || w > W * 1.3) continue;
    ctx.globalAlpha = clamp(0.9 - p.forward / 15000, 0.25, 0.9);
    ctx.fillStyle = sky.night ? "#27436e" : sky.storm ? "#93a7ad" : "#ffffff";
    for (let i = 0; i < c.puffs; i++) {
      const px = p.x + Math.sin(c.seed + i * 2.1) * w * 0.34;
      const py = p.y + Math.cos(c.seed + i * 1.7) * w * 0.07;
      ctx.beginPath();
      ctx.ellipse(px, py, w * (0.30 - i * 0.028), w * 0.13, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = sky.night ? "rgba(20,40,74,0.35)" : "rgba(255,183,120,0.20)";
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.08, w * 0.36, w * 0.05, 0, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  void time;
}

export function drawOcean(ctx, W, H, plane, sky, time) {
  const horizon = H * 0.46 + Math.tan((plane.pitchDeg * Math.PI) / 180) * H * 0.28;
  const grad = ctx.createLinearGradient(0, horizon, 0, H);
  grad.addColorStop(0, sky.seaShallow); grad.addColorStop(0.35, sky.seaMid);
  grad.addColorStop(1, sky.seaDeep);
  ctx.fillStyle = grad; ctx.fillRect(0, Math.max(0, horizon), W, H);
  // Sun glitter path and moving whitecaps on a world grid.
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const step = 520;
  const startX = Math.floor((plane.x - 6500) / step) * step;
  const startZ = Math.floor((plane.z - 6500) / step) * step;
  ctx.lineCap = "round";
  for (let gx = startX; gx < plane.x + 6500; gx += step) {
    for (let gz = startZ; gz < plane.z + 6500; gz += step) {
      const wobble = Math.sin(gx * 0.013 + gz * 0.017 + time * 1.6) * 60;
      const p = projectPoint(camera, plane, "chase", gx + wobble, gz, 0);
      if (!p || !p.onScreen || p.forward > 9500) continue;
      const len = clamp(150 * p.scale, 2, 46);
      ctx.strokeStyle = `rgba(234,255,247,${clamp(0.75 - p.forward / 12000, 0.12, 0.7)})`;
      ctx.lineWidth = clamp(7 * p.scale, 1, 4);
      ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y);
      ctx.quadraticCurveTo(p.x, p.y - len * 0.16, p.x + len / 2, p.y); ctx.stroke();
    }
  }
}

const TERRAIN_COLOURS = {
  volcanic: ["#c96f4a", "#7a4a3a", "#4c3430"], jungle: ["#7cc46a", "#4da35c", "#2e7d46"],
  desert: ["#f2d492", "#e8b96a", "#c98f45"], snowcap: ["#9db8a4", "#6d8f7d", "#ffffff"],
  port: ["#8fce74", "#57a95e", "#35784a"], atoll: ["#f7e3a1", "#63c98a", "#2f9e6e"],
};

function scaledCoast(island, factor, altFt) {
  return island.coast.map((p) => ({
    x: island.x + (p.x - island.x) * factor,
    z: island.z + (p.z - island.z) * factor, altFt,
  }));
}

export function drawIslands(ctx, W, H, plane, view, sky, time) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const sorted = ISLANDS.map((island) => ({
    island, centre: projectPoint(camera, plane, view, island.x, island.z, island.peakFt * 0.4),
  })).filter((e) => e.centre && e.centre.forward < 13500)
    .sort((a, b) => b.centre.forward - a.centre.forward);
  for (const { island, centre } of sorted) {
    const colours = TERRAIN_COLOURS[island.type];
    const haze = sky.horizon;
    // Shore foam ring, sand, then two raised contour layers to the peak.
    const foam = projectPolygon(camera, plane, view, scaledCoast(island, 1.09, 4));
    drawProjectedPolygon(ctx, foam, sky.night ? "#1d5d7d" : "rgba(234,255,247,0.85)");
    const layers = [
      [1.0, 30, PALETTE.sand], [0.84, island.peakFt * 0.22, colours[0]],
      [0.58, island.peakFt * 0.48, colours[1]], [0.33, island.peakFt * 0.74, colours[2]],
      [0.13, island.peakFt, island.type === "snowcap" ? "#ffffff"
        : island.type === "volcanic" ? "#38282a" : colours[2]],
    ];
    for (const [factor, alt, colour] of layers) {
      const poly = projectPolygon(camera, plane, view, scaledCoast(island, factor, alt));
      const base = colour.startsWith("#") ? hazeColour(colour, centre.forward, haze) : colour;
      drawProjectedPolygon(ctx, poly, base,
        sky.night ? "rgba(120,180,230,0.25)" : "rgba(16,60,50,0.28)", 1.2);
    }
    if (island.type === "volcanic" && centre.forward < 4500) {
      drawVolcanoGlow(ctx, camera, plane, view, island, time);
    }
    if (centre.forward < 6500) drawIslandProps(ctx, camera, plane, view, island, sky, time);
    if (centre.forward < 5200 && centre.onScreen) {
      label(ctx, island.name.toUpperCase(), centre.x, centre.y - island.radius * centre.scale * 0.30,
        clamp(30 * centre.scale, 11, 21), sky.night ? "#cfe6ff" : "rgba(255,247,224,0.95)", "center", 800);
    }
  }
}

function drawVolcanoGlow(ctx, camera, plane, view, island, time) {
  const top = projectPoint(camera, plane, view, island.x, island.z, island.peakFt + 30);
  if (!top || !top.onScreen) return;
  const r = clamp(70 * top.scale, 2, 12);
  const glow = ctx.createRadialGradient(top.x, top.y, 1, top.x, top.y, r * 2.6);
  glow.addColorStop(0, "rgba(255,140,50,0.75)"); glow.addColorStop(1, "rgba(255,80,30,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(top.x, top.y, r * 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = "#ff7a2e"; ctx.beginPath();
  ctx.ellipse(top.x, top.y, r, r * 0.36, 0, 0, 7); ctx.fill();
  // Smoke plume drifting sideways.
  ctx.fillStyle = "rgba(240,240,238,0.22)";
  for (let i = 0; i < 3; i++) {
    const drift = ((time * 26 + i * 70) % 340);
    const p = projectPoint(camera, plane, view, island.x + drift, island.z + drift * 0.2,
      island.peakFt + 130 + i * 120);
    if (p) { ctx.beginPath(); ctx.ellipse(p.x, p.y, r * (1 + i * 0.5), r * 0.55, 0, 0, 7); ctx.fill(); }
  }
}

function drawIslandProps(ctx, camera, plane, view, island, sky, time) {
  for (const tree of island.trees) {
    const base = projectPoint(camera, plane, view, tree.x, tree.z, island.peakFt * 0.22);
    if (!base || !base.onScreen) continue;
    const h = clamp(tree.h * base.scale, 2, 34);
    ctx.strokeStyle = "#5d4630"; ctx.lineWidth = clamp(9 * base.scale, 1, 3.4);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - h * 0.55); ctx.stroke();
    ctx.fillStyle = tree.hue < 0.5 ? PALETTE.jungle : PALETTE.pine;
    ctx.beginPath(); ctx.moveTo(base.x - h * 0.34, base.y - h * 0.4);
    ctx.lineTo(base.x, base.y - h); ctx.lineTo(base.x + h * 0.34, base.y - h * 0.4);
    ctx.closePath(); ctx.fill();
  }
  for (const b of island.buildings) {
    const base = projectPoint(camera, plane, view, b.x, b.z, 70);
    if (!base || !base.onScreen) continue;
    const w = clamp(b.w * base.scale, 3, 52), h = clamp(b.h * base.scale, 4, 110);
    ctx.fillStyle = b.tone < 0.4 ? "#f2e3c2" : b.tone < 0.75 ? "#e8b48a" : "#cfe0e8";
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = "#b5502f";
    ctx.beginPath(); ctx.moveTo(base.x - w * 0.62, base.y - h);
    ctx.lineTo(base.x, base.y - h - w * 0.34); ctx.lineTo(base.x + w * 0.62, base.y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sky.night ? "#ffd76a" : "rgba(30,70,90,0.75)";
    const rows = Math.max(1, Math.floor(h / 16));
    for (let r = 0; r < rows; r++) ctx.fillRect(base.x - w * 0.28, base.y - h + 6 + r * 15, w * 0.18, 6);
  }
  if (island.lighthouse) {
    const lx = island.x + island.radius * 0.62, lz = island.z - island.radius * 0.4;
    const base = projectPoint(camera, plane, view, lx, lz, 60);
    if (base && base.onScreen) {
      const h = clamp(300 * base.scale, 8, 120), w = h * 0.20;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#ffffff" : "#d94f30";
        ctx.fillRect(base.x - w / 2, base.y - h + (h / 4) * i, w, h / 4);
      }
      const beam = 0.5 + 0.5 * Math.sin(time * 1.7 + island.id);
      ctx.fillStyle = `rgba(255,230,140,${0.35 + beam * 0.6})`;
      ctx.beginPath(); ctx.arc(base.x, base.y - h - 4, clamp(26 * base.scale, 3, 13), 0, 7); ctx.fill();
    }
  }
}

export function drawRunwaysAndCarrier(ctx, W, H, plane, view, sky, time) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const fields = [...AIRFIELDS, CARRIER].map((field) => ({
    field, centre: projectPoint(camera, plane, view, field.x, field.z, field.elevFt),
  })).filter((e) => e.centre && e.centre.forward < 12000)
    .sort((a, b) => b.centre.forward - a.centre.forward);
  for (const { field, centre } of fields) {
    const isCarrier = field.id === "carrier";
    if (isCarrier) drawCarrierHull(ctx, camera, plane, view, field, sky);
    const corners = projectPolygon(camera, plane, view, runwayCorners(field));
    drawProjectedPolygon(ctx, corners, isCarrier ? "#3d4a55" : "#454f57",
      sky.night ? "#ffd76a" : "#ffffff", 2);
    drawRunwayMarkings(ctx, camera, plane, view, field, sky, time);
    if (centre.onScreen && centre.forward < 7000) {
      label(ctx, field.name.toUpperCase(), centre.x, centre.y - clamp(190 * centre.scale, 16, 64),
        clamp(26 * centre.scale, 11, 19), PALETTE.cream, "center", 800);
    }
  }
}

function drawCarrierHull(ctx, camera, plane, view, field, sky) {
  const wide = { ...field, width: field.width * 1.55, length: field.length * 1.08, elevFt: 18 };
  drawProjectedPolygon(ctx, projectPolygon(camera, plane, view, runwayCorners(wide)),
    sky.night ? "#1d2c3d" : "#5b6b78", "#22303c", 2);
  const bow = { ...field, length: field.length * 0.24 };
  const r = (field.heading * Math.PI) / 180;
  bow.x = field.x + Math.sin(r) * field.length * 0.58;
  bow.z = field.z + Math.cos(r) * field.length * 0.58;
  drawProjectedPolygon(ctx, projectPolygon(camera, plane, view, runwayCorners(bow)),
    "#6d7f8e", "#22303c", 2);
  // Island tower with lit windows.
  const towerX = field.x + Math.cos(r) * field.width * 1.02;
  const towerZ = field.z - Math.sin(r) * field.width * 1.02;
  const base = projectPoint(camera, plane, view, towerX, towerZ, field.elevFt);
  if (base && base.onScreen) {
    const h = clamp(230 * base.scale, 8, 96), w = h * 0.36;
    ctx.fillStyle = "#8496a6"; ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = "#ffd76a";
    for (let i = 0; i < 4; i++) ctx.fillRect(base.x - w * 0.32, base.y - h + 8 + i * h * 0.2, w * 0.64, 5);
  }
}

function runwayPoint(field, alongFrac, sideFrac) {
  const r = (field.heading * Math.PI) / 180;
  const along = alongFrac * field.length, side = sideFrac * field.width;
  return { x: field.x + Math.sin(r) * along + Math.cos(r) * side,
    z: field.z + Math.cos(r) * along - Math.sin(r) * side, altFt: field.elevFt + 3 };
}

function drawRunwayMarkings(ctx, camera, plane, view, field, sky, time) {
  const line = (a, b, colour, widthFt) => {
    const pa = projectPoint(camera, plane, view, a.x, a.z, a.altFt);
    const pb = projectPoint(camera, plane, view, b.x, b.z, b.altFt);
    if (!pa || !pb) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(widthFt * ((pa.scale + pb.scale) / 2), 1, 15);
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  };
  for (let i = 0; i < 9; i++) {                       // centreline dashes
    const t = -0.44 + i * 0.11;
    line(runwayPoint(field, t, 0), runwayPoint(field, t + 0.055, 0), "#ffffff", 13);
  }
  for (const end of [-0.48, 0.48]) {                  // threshold piano keys
    for (let k = -2; k <= 2; k++) {
      line(runwayPoint(field, end, k * 0.16),
        runwayPoint(field, end + (end < 0 ? 0.07 : -0.07), k * 0.16), "#ffffff", 15);
    }
  }
  if (field.id === "carrier") {                        // arrestor wires
    for (let i = 0; i < 4; i++) {
      const t = -0.26 + i * 0.055;
      line(runwayPoint(field, t, -0.5), runwayPoint(field, t, 0.5), "#ffc93c", 9);
    }
  }
  // Edge lights, blinking in sequence — unmissable at night.
  for (let i = 0; i <= 10; i++) {
    for (const side of [-0.56, 0.56]) {
      const pt = runwayPoint(field, -0.5 + i * 0.1, side);
      const p = projectPoint(camera, plane, view, pt.x, pt.z, pt.altFt + 12);
      if (!p || !p.onScreen) continue;
      const blink = 0.55 + 0.45 * Math.sin(time * 4 - i * 0.8);
      ctx.fillStyle = sky.night ? `rgba(255,215,106,${blink})` : "rgba(255,240,190,0.9)";
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(17 * p.scale, 1.6, 7), 0, 7); ctx.fill();
    }
  }
}

export function drawRings(ctx, W, H, plane, view, rings, nextIndex, time, sky) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const entries = rings.map((ring, i) => ({
    ring, i, p: projectPoint(camera, plane, view, ring.x, ring.z, ring.altFt),
  })).filter((e) => e.p && e.p.forward < 11000).sort((a, b) => b.p.forward - a.p.forward);
  for (const { ring, i, p } of entries) {
    if (!p.onScreen) continue;
    if (i < nextIndex && p.forward < 1500) continue;   // just-flown hoops clear the view
    const isNext = i === nextIndex, passed = i < nextIndex;
    const radiusPx = clamp(ring.radiusFt * p.scale, 4, H * 0.44);
    const squash = clamp(Math.abs(Math.cos(((ring.heading - plane.heading) * Math.PI) / 180)), 0.22, 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = passed ? 0.20
      : clamp(1.15 - p.forward / 11000, 0.35, 1) * (isNext ? 1 : Math.max(0.30, 1 - (i - nextIndex) * 0.38));
    if (isNext) {
      const pulse = 1 + Math.sin(time * 5) * 0.045;
      ctx.strokeStyle = "rgba(255,201,60,0.35)";
      ctx.lineWidth = clamp(radiusPx * 0.30, 4, 34);
      ctx.beginPath(); ctx.ellipse(0, 0, radiusPx * pulse, radiusPx * pulse, 0, 0, 7); ctx.stroke();
    }
    ctx.strokeStyle = passed ? "#57d98a" : isNext ? PALETTE.gold : PALETTE.teal;
    ctx.lineWidth = clamp(radiusPx * 0.13, 2.5, 20);
    ctx.beginPath(); ctx.ellipse(0, 0, radiusPx * squash, radiusPx, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = clamp(radiusPx * 0.035, 1, 5);
    ctx.beginPath(); ctx.ellipse(0, 0, radiusPx * squash * 0.93, radiusPx * 0.93, 0, 0, 7); ctx.stroke();
    // Chevron studs around the hoop so it reads as a target, not a bubble.
    ctx.fillStyle = isNext ? "#fff3b0" : "#d9fff4";
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * (isNext ? 0.7 : 0.15);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radiusPx * squash, Math.sin(a) * radiusPx,
        clamp(radiusPx * 0.055, 1.6, 8), 0, 7);
      ctx.fill();
    }
    ctx.restore();
    if (isNext && p.forward > 500) {
      label(ctx, `NEXT RING ${Math.round(p.forward / 10) * 10} m`, p.x, p.y - radiusPx - 20,
        clamp(radiusPx * 0.22, 13, 24), PALETTE.gold, "center", 900);
    }
    void sky;
  }
}

export function drawDropTarget(ctx, W, H, plane, view, target, aim, time, kind) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const p = projectPoint(camera, plane, view, target.x, target.z, target.altFt ?? 0);
  if (p && p.onScreen) {
    const r = clamp(target.radius * p.scale, 8, 320);
    const colours = kind === "water" ? ["#ff5a4e", "#ff9f2e", "#ffc93c"] : ["#ff5a4e", "#ffffff", "#2ee6c8"];
    colours.forEach((colour, i) => {
      ctx.strokeStyle = colour; ctx.lineWidth = clamp(r * 0.07, 2, 12);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * (1 - i * 0.3), r * (1 - i * 0.3) * 0.42, 0, 0, 7);
      ctx.stroke();
    });
    if (kind === "water") drawFire(ctx, p.x, p.y, r, time);
    label(ctx, target.label.toUpperCase(), p.x, p.y - r * 0.55 - 14,
      clamp(r * 0.16, 12, 22), "#ffffff", "center", 900);
  }
  if (aim) {
    const a = projectPoint(camera, plane, view, aim.x, aim.z, target.altFt ?? 0);
    if (a && a.onScreen) {
      const r = clamp(120 * a.scale, 9, 42);
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(a.x - r * 1.5, a.y); ctx.lineTo(a.x - r * 0.4, a.y);
      ctx.moveTo(a.x + r * 0.4, a.y); ctx.lineTo(a.x + r * 1.5, a.y);
      ctx.moveTo(a.x, a.y - r * 1.5); ctx.lineTo(a.x, a.y - r * 0.4);
      ctx.moveTo(a.x, a.y + r * 0.4); ctx.lineTo(a.x, a.y + r * 1.5);
      ctx.stroke();
      label(ctx, "DROP AIM", a.x, a.y + r + 16, 14, PALETTE.gold, "center", 900);
    }
  }
}

function drawFire(ctx, x, y, r, time) {
  for (let i = 0; i < 14; i++) {
    const fx = x + Math.sin(i * 2.7) * r * 0.55;
    const flicker = 0.75 + 0.35 * Math.sin(time * 11 + i * 1.9);
    const fh = r * 0.55 * flicker * (1 - Math.abs(i - 7) / 11);
    const grad = ctx.createLinearGradient(fx, y, fx, y - fh);
    grad.addColorStop(0, "rgba(228,87,46,0.95)"); grad.addColorStop(1, "rgba(255,201,60,0.15)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(fx - r * 0.09, y);
    ctx.quadraticCurveTo(fx, y - fh, fx + r * 0.09, y); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "rgba(70,70,74,0.5)";
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(x + i * r * 0.22, y - r * (0.7 + i * 0.34), r * (0.2 + i * 0.09), r * 0.14, 0, 0, 7);
    ctx.fill();
  }
}

export function drawRescueRaft(ctx, W, H, plane, view, raft, time) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  const p = projectPoint(camera, plane, view, raft.x, raft.z, 10);
  if (!p || !p.onScreen) return;
  const r = clamp(190 * p.scale, 10, 130);
  ctx.strokeStyle = "#ff9f2e"; ctx.lineWidth = clamp(r * 0.16, 3, 16);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.42, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.ellipse(p.x, p.y - r * 0.1, r * 0.55, r * 0.24, 0, 0, 7); ctx.fill();
  const flare = 0.5 + 0.5 * Math.sin(time * 6);
  ctx.fillStyle = `rgba(255,90,78,${0.5 + flare * 0.5})`;
  ctx.beginPath(); ctx.arc(p.x, p.y - r * (0.8 + flare * 0.5), clamp(r * 0.14, 3, 14), 0, 7); ctx.fill();
  label(ctx, "LIFE RAFT — PASS LOW & SLOW", p.x, p.y - r - 18,
    clamp(r * 0.2, 12, 22), "#ffd76a", "center", 900);
}

export function drawRain(ctx, W, H, time, intensity = 1) {
  ctx.strokeStyle = "rgba(210,235,250,0.55)"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
  const rng = makeRng(Math.floor(time * 14));
  ctx.beginPath();
  for (let i = 0; i < 130 * intensity; i++) {
    const x = rng() * (W + 120) - 60, y = rng() * H;
    ctx.moveTo(x, y); ctx.lineTo(x - 13, y + 34);
  }
  ctx.stroke();
}

export function drawFallingDrops(ctx, W, H, plane, view, drops) {
  const camera = { width: W, height: H, focal: H * 0.92, horizonY: H * 0.46 };
  for (const drop of drops) {
    const p = projectPoint(camera, plane, view, drop.x, drop.z, drop.altFt);
    if (!p || !p.onScreen) continue;
    const s = clamp(90 * p.scale, 4, 44);
    if (drop.kind === "water") {
      ctx.fillStyle = "rgba(90,200,255,0.85)";
      ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 0.7, s * 1.15, 0, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = "#c98f45"; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.8);
      ctx.strokeStyle = "#7a4a21"; ctx.lineWidth = 2;
      ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s * 0.8);
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.85, s * 0.62, Math.PI, 0); ctx.stroke();
    }
    if (drop.splash) {
      ctx.strokeStyle = "rgba(234,255,247,0.9)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, s * drop.splash, s * drop.splash * 0.4, 0, 0, 7);
      ctx.stroke();
    }
  }
}
