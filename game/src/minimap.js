// Chart minimap: all 20 islands, the sortie route, airfields, carrier,
// next objective and the aircraft arrow — the quantified world at a glance.
import { PALETTE, clamp, label, panel, headingVector } from "./config.js";
import { ISLANDS, AIRFIELDS, CARRIER } from "./world-islands.js";

const TYPE_COLOURS = { volcanic: "#c96f4a", jungle: "#4da35c", desert: "#e8b96a",
  snowcap: "#eef6ff", port: "#7cc46a", atoll: "#63c98a" };

export function drawMinimap(ctx, x, y, size, plane, objectives, objectiveIndex, routeRings) {
  panel(ctx, x, y, size, size + 30);
  label(ctx, "TIDELINE CHART · 20 ISLANDS", x + size / 2, y + 16, 14, PALETTE.cream, "center", 900);
  const mapY = y + 30, scale = size / 15000;
  const px = (wx) => x + wx * scale;
  const py = (wz) => mapY + size - wz * scale;
  // Sea grid.
  ctx.fillStyle = "#0d5f7a"; ctx.fillRect(x + 4, mapY + 4, size - 8, size - 8);
  ctx.strokeStyle = "rgba(160,235,255,0.16)"; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(x + (size / 5) * i, mapY + 4);
    ctx.lineTo(x + (size / 5) * i, mapY + size - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 4, mapY + (size / 5) * i);
    ctx.lineTo(x + size - 4, mapY + (size / 5) * i); ctx.stroke();
  }
  // Route line under the islands' labels.
  if (routeRings?.length) {
    ctx.strokeStyle = "rgba(255,201,60,0.85)"; ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]); ctx.beginPath();
    routeRings.forEach((ring, i) => {
      if (i === 0) ctx.moveTo(px(ring.x), py(ring.z));
      else ctx.lineTo(px(ring.x), py(ring.z));
    });
    ctx.stroke(); ctx.setLineDash([]);
    for (const ring of routeRings) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(px(ring.x), py(ring.z), 3.2, 0, 7); ctx.fill();
    }
  }
  for (const island of ISLANDS) {
    ctx.fillStyle = TYPE_COLOURS[island.type];
    ctx.beginPath();
    island.coast.forEach((p, i) => {
      if (i === 0) ctx.moveTo(px(p.x), py(p.z)); else ctx.lineTo(px(p.x), py(p.z));
    });
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(234,255,247,0.65)"; ctx.lineWidth = 1; ctx.stroke();
  }
  for (const field of AIRFIELDS) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px(field.x) - 6, py(field.z) - 2.4, 12, 4.8);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
    ctx.strokeRect(px(field.x) - 6, py(field.z) - 2.4, 12, 4.8);
  }
  // Carrier as a little deck with a tower dot.
  ctx.save(); ctx.translate(px(CARRIER.x), py(CARRIER.z));
  ctx.rotate(((CARRIER.heading - 90) * Math.PI) / 180);
  ctx.fillStyle = "#8496a6"; ctx.fillRect(-13, -4, 26, 8);
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(-13, -1, 26, 2);
  ctx.restore();
  label(ctx, "CV", px(CARRIER.x) - 4, py(CARRIER.z) + 16, 11, PALETTE.gold, "center", 900);
  // Next objective beacon.
  const objective = objectives?.[objectiveIndex];
  const target = objective?.ring ?? objective?.target ?? objective?.field;
  if (target) {
    const pulse = 7 + Math.sin(Date.now() / 180) * 2.4;
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(px(target.x), py(target.z), pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(px(target.x), py(target.z), 3.4, 0, 7); ctx.fill();
  }
  // Aircraft arrow.
  const fwd = headingVector(plane.heading);
  const ax = px(plane.x), ay = py(plane.z);
  ctx.fillStyle = "#ffffff"; ctx.strokeStyle = PALETTE.planeTrim; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ax + fwd.x * 13, ay - fwd.z * 13);
  ctx.lineTo(ax - fwd.z * 8 - fwd.x * 7, ay - fwd.x * 8 + fwd.z * 7);
  ctx.lineTo(ax + fwd.z * 8 - fwd.x * 7, ay + fwd.x * 8 + fwd.z * 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  label(ctx, "N ↑", x + size - 24, mapY + 16, 13, PALETTE.cream, "center", 900);
  return { px, py };
}

export function drawChartMapLarge(ctx, x, y, size, routeRings, highlightIsland = -1) {
  const scale = size / 15000;
  const px = (wx) => x + wx * scale;
  const py = (wz) => y + size - wz * scale;
  ctx.fillStyle = "#0d5f7a";
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 16); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  if (routeRings?.length) {
    ctx.strokeStyle = "rgba(255,201,60,0.9)"; ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]); ctx.beginPath();
    routeRings.forEach((ring, i) => i === 0
      ? ctx.moveTo(px(ring.x), py(ring.z)) : ctx.lineTo(px(ring.x), py(ring.z)));
    ctx.stroke(); ctx.setLineDash([]);
  }
  ISLANDS.forEach((island, i) => {
    ctx.fillStyle = TYPE_COLOURS[island.type];
    ctx.beginPath();
    island.coast.forEach((p, j) => j === 0
      ? ctx.moveTo(px(p.x), py(p.z)) : ctx.lineTo(px(p.x), py(p.z)));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = i === highlightIsland ? PALETTE.gold : "rgba(234,255,247,0.7)";
    ctx.lineWidth = i === highlightIsland ? 3 : 1.2; ctx.stroke();
    if (island.radius > 760) {
      label(ctx, island.name, px(island.x), py(island.z),
        clamp(island.radius * scale * 0.16, 10, 15), "#ffffff", "center", 800);
    }
  });
  for (const field of AIRFIELDS) {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(px(field.x) - 9, py(field.z) - 3.4, 18, 6.8);
    label(ctx, "✈", px(field.x), py(field.z) - 13, 14, "#ffffff", "center", 900);
  }
  ctx.save(); ctx.translate(px(CARRIER.x), py(CARRIER.z));
  ctx.rotate(((CARRIER.heading - 90) * Math.PI) / 180);
  ctx.fillStyle = "#8496a6"; ctx.fillRect(-19, -6, 38, 12);
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(-19, -1.6, 38, 3.2);
  ctx.restore();
  label(ctx, "CSV TIDELINE", px(CARRIER.x), py(CARRIER.z) - 18, 12, PALETTE.gold, "center", 900);
}
