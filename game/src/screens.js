// Menu, mission select, debrief, help and pause screens. The mission board
// quantifies the whole game up front: islands, rings, sorties, medals.
import { PALETTE, label, panel, formatClock, clamp } from "./config.js";
import { SORTIES, MEDAL_COLOURS } from "./missions.js";
import { drawChartMapLarge } from "./minimap.js";
import { routeById } from "./routes-rings.js";
import { CONTROL_LINES } from "./input.js";

export function drawMissionSelect(ctx, W, H, selectedIndex, medals, time) {
  drawBackdrop(ctx, W, H, time);
  label(ctx, "✉  TIDELINE POST", W / 2, 52, 54, "#ffffff", "center", 900);
  label(ctx, "20 islands · 84 rings · 7 sorties + free flight · 4 airfields + carrier deck",
    W / 2, 94, 22, PALETTE.gold, "center", 900);
  label(ctx, "Chase + cockpit gauges · cargo & fire drops · storm rescue · night mail · stall / fuel / hull / wind",
    W / 2, 122, 17, PALETTE.cream, "center", 700);

  const mapSize = Math.min(H - 205, W * 0.40);
  drawChartMapLarge(ctx, 34, 148, mapSize,
    SORTIES[selectedIndex].routeId ? routeById(SORTIES[selectedIndex].routeId).rings : null);
  label(ctx, "Gold dashes = selected route · ✈ airfield · CV carrier",
    34 + mapSize / 2, 160 + mapSize, 14, PALETTE.cream, "center", 700);

  const listX = 58 + mapSize, listW = W - listX - 30;
  const rowH = Math.min(66, (H - 230) / SORTIES.length);
  SORTIES.forEach((sortie, i) => {
    const y = 148 + i * (rowH + 7);
    const selected = i === selectedIndex;
    panel(ctx, listX, y, listW, rowH,
      selected ? "rgba(84,56,8,0.92)" : "rgba(9,32,44,0.80)");
    if (selected) {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(listX, y, listW, rowH, 12); ctx.stroke();
    }
    label(ctx, sortie.name, listX + 18, y + rowH * 0.34, 21,
      selected ? "#ffffff" : PALETTE.cream, "left", 900);
    label(ctx, sortie.detail, listX + 18, y + rowH * 0.72, 15, PALETTE.muted, "left", 700);
    const medal = medals[sortie.id];
    if (medal) {
      ctx.fillStyle = MEDAL_COLOURS[medal];
      ctx.beginPath(); ctx.arc(listX + listW - 36, y + rowH / 2, 21, 0, 7); ctx.fill();
      label(ctx, medal, listX + listW - 36, y + rowH / 2, 22, "#10222e", "center", 900);
    } else {
      label(ctx, sortie.parSeconds ? `PAR ${formatClock(sortie.parSeconds)}` : "NO CLOCK",
        listX + listW - 54, y + rowH / 2, 14, PALETTE.muted, "center", 800);
    }
  });
  label(ctx, "↑ ↓ choose sortie · ENTER fly · C view · H help · M mute",
    W / 2, H - 28, 19, "#ffffff", "center", 900);
}

function drawBackdrop(ctx, W, H, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#2e7fb8"); grad.addColorStop(0.52, "#79c4d8");
  grad.addColorStop(0.72, "#f7c873"); grad.addColorStop(0.74, "#12809b");
  grad.addColorStop(1, "#0d5f7a");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,243,176,0.95)";
  ctx.beginPath(); ctx.arc(W * 0.86, H * 0.16, 46, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 7; i++) {
    const x = ((i * 230 + time * 9) % (W + 260)) - 130;
    const y = 60 + (i % 3) * 44;
    ctx.beginPath(); ctx.ellipse(x, y, 54, 16, 0, 0, 7);
    ctx.ellipse(x + 34, y + 5, 38, 12, 0, 0, 7); ctx.fill();
  }
  // Distant island silhouettes on the horizon.
  ctx.fillStyle = "rgba(37,107,74,0.75)";
  for (const [fx, fw, fh] of [[0.08, 0.20, 0.10], [0.38, 0.26, 0.14], [0.72, 0.22, 0.09]]) {
    ctx.beginPath(); ctx.moveTo(W * fx, H * 0.74);
    ctx.quadraticCurveTo(W * (fx + fw / 2), H * (0.74 - fh), W * (fx + fw), H * 0.74);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(234,255,247,0.7)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + Math.sin(time * 1.4 + i) * 18) % W;
    const y = H * 0.79 + (i % 5) * H * 0.042;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 44, y); ctx.stroke();
  }
}

export function drawDebrief(ctx, W, H, result, time) {
  drawBackdrop(ctx, W, H, time);
  panel(ctx, W * 0.07, 34, W * 0.86, H - 92, "rgba(8,28,40,0.92)");
  label(ctx, "SORTIE DEBRIEF", W / 2, 76, 42, "#ffffff", "center", 900);
  label(ctx, result.sortie.name, W / 2, 112, 21, PALETTE.gold, "center", 800);
  // Medal disc with ribbon.
  const mx = W * 0.20, my = H * 0.34;
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.beginPath(); ctx.moveTo(mx - 34, my - 118); ctx.lineTo(mx - 8, my - 30);
  ctx.lineTo(mx + 8, my - 30); ctx.lineTo(mx + 34, my - 118); ctx.closePath(); ctx.fill();
  ctx.fillStyle = MEDAL_COLOURS[result.medal];
  ctx.beginPath(); ctx.arc(mx, my, 74, 0, 7); ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.stroke();
  label(ctx, result.medal, mx, my - 8, 76, "#10222e", "center", 900);
  label(ctx, "MEDAL", mx, my + 42, 17, "#10222e", "center", 900);
  label(ctx, result.headline, mx, my + 112, 19, PALETTE.cream, "center", 800);
  label(ctx, `TOTAL ${result.total.toLocaleString("en-US")}`, mx, my + 146, 30, PALETTE.gold, "center", 900);

  drawStatsTable(ctx, W * 0.36, 148, W * 0.27, result);
  drawRecorderGraph(ctx, W * 0.665, 148, W * 0.265, 238, result.trace);
  drawScoreBreakdown(ctx, W * 0.665, 410, W * 0.265, result);
  label(ctx, "Medals: S ≥ 9,500 · A ≥ 6,800 · B ≥ 4,200 · C delivered — bullseyes and hull kept raise the grade",
    W / 2, H - 138, 17, PALETTE.muted, "center", 700);
  label(ctx, "20 islands · 84 rings · 7 sorties · 4 airfields + carrier — the post always flies",
    W / 2, H - 110, 17, PALETTE.gold, "center", 800);
  label(ctx, "ENTER fly again · ESC mission board", W / 2, H - 78, 19, "#ffffff", "center", 900);
}

function drawStatsTable(ctx, x, y, w, result) {
  panel(ctx, x, y, w, 392, "rgba(255,255,255,0.07)");
  label(ctx, "FLIGHT LOG", x + w / 2, y + 28, 19, PALETTE.gold, "center", 900);
  const rows = [
    ["Time airborne", formatClock(result.elapsed)],
    ["Par time", result.sortie.parSeconds ? formatClock(result.sortie.parSeconds) : "—"],
    ["Rings threaded", String(result.ringsHit)],
    ["Bullseyes", String(result.bullseyes)],
    ["Drops on target", String(result.drops)],
    ["Best combo", `×${result.bestCombo.toFixed(1)}`],
    ["Fuel remaining", `${Math.round(result.fuel)}%`],
    ["Hull remaining", `${Math.round(result.hull)}%`],
    ["Landing", result.landingLabel],
    ["Objectives", `${result.objectivesDone}/${result.objectivesTotal}`],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 66 + i * 33;
    if (i % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(x + 10, ry - 15, w - 20, 30); }
    label(ctx, name, x + 20, ry, 16.5, PALETTE.muted, "left", 700);
    label(ctx, value, x + w - 20, ry, 17, "#ffffff", "right", 900);
  });
}

function drawRecorderGraph(ctx, x, y, w, h, trace) {
  panel(ctx, x, y, w, h, "rgba(255,255,255,0.07)");
  label(ctx, "FLIGHT RECORDER", x + w / 2, y + 24, 18, PALETTE.gold, "center", 900);
  label(ctx, "— altitude ft", x + 18, y + 48, 14, PALETTE.teal, "left", 800);
  label(ctx, "— airspeed kt", x + w - 18, y + 48, 14, PALETTE.amber, "right", 800);
  const gx = x + 22, gy = y + 66, gw = w - 44, gh = h - 96;
  ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(gx, gy + (gh / 4) * i);
    ctx.lineTo(gx + gw, gy + (gh / 4) * i); ctx.stroke();
  }
  const series = (key, max, colour) => {
    if (!trace.length) return;
    ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineJoin = "round";
    ctx.beginPath();
    trace.forEach((point, i) => {
      const px = gx + (i / Math.max(1, trace.length - 1)) * gw;
      const py = gy + gh - clamp(point[key] / max, 0, 1) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  };
  series("altFt", 2600, PALETTE.teal);
  series("speedKt", 230, PALETTE.amber);
  label(ctx, "takeoff → touchdown", x + w / 2, y + h - 16, 13, PALETTE.muted, "center", 700);
}

function drawScoreBreakdown(ctx, x, y, w, result) {
  panel(ctx, x, y, w, 130, "rgba(255,255,255,0.07)");
  label(ctx, "SCORE BREAKDOWN", x + w / 2, y + 24, 17, PALETTE.gold, "center", 900);
  const rows = [["Flying points", result.points], ["Time bonus", result.timeBonus],
    ["Hull bonus", result.hullBonus]];
  const max = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  rows.forEach(([name, value], i) => {
    const ry = y + 54 + i * 27;
    label(ctx, name, x + 16, ry, 14.5, PALETTE.muted, "left", 700);
    ctx.fillStyle = value < 0 ? PALETTE.red : PALETTE.teal;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.44, ry - 7, Math.max(4, (Math.abs(value) / max) * w * 0.34), 14, 6);
    ctx.fill();
    label(ctx, value.toLocaleString("en-US"), x + w - 14, ry, 15, "#ffffff", "right", 900);
  });
}

export function drawHelpOverlay(ctx, W, H) {
  ctx.fillStyle = "rgba(5,20,30,0.72)"; ctx.fillRect(0, 0, W, H);
  const w = Math.min(680, W * 0.8), x = W / 2 - w / 2;
  panel(ctx, x, 60, w, H - 120, "rgba(8,28,40,0.96)");
  label(ctx, "HOW TO FLY THE POST", W / 2, 104, 32, "#ffffff", "center", 900);
  label(ctx, "Bank to turn · pull gently · watch fuel, hull and the stall buzzer",
    W / 2, 140, 16.5, PALETTE.gold, "center", 700);
  CONTROL_LINES.forEach(([keys, what], i) => {
    const y = 182 + i * 40;
    label(ctx, keys, x + 44, y, 18, PALETTE.teal, "left", 900);
    label(ctx, what, x + w - 44, y, 17, PALETTE.cream, "right", 700);
  });
  label(ctx, "H or ESC to close", W / 2, H - 92, 16, PALETTE.muted, "center", 800);
}

export function drawPauseOverlay(ctx, W, H) {
  ctx.fillStyle = "rgba(5,20,30,0.62)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 250, H / 2 - 110, 500, 220, "rgba(8,28,40,0.95)");
  label(ctx, "PAUSED", W / 2, H / 2 - 52, 44, "#ffffff", "center", 900);
  label(ctx, "P resume · H help · ESC mission board", W / 2, H / 2 + 8, 18, PALETTE.cream, "center", 800);
  label(ctx, "The mail can wait. The tide cannot.", W / 2, H / 2 + 48, 16, PALETTE.gold, "center", 700);
}

export function drawCrashOverlay(ctx, W, H, plane) {
  ctx.fillStyle = "rgba(60,10,6,0.45)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, H * 0.30, 600, 190, "rgba(40,12,10,0.94)");
  label(ctx, "AIRCRAFT DOWN", W / 2, H * 0.30 + 48, 40, "#ffffff", "center", 900);
  label(ctx, plane.lastTouchdown?.label ?? "The sea claims another mail plane",
    W / 2, H * 0.30 + 94, 19, PALETTE.cream, "center", 800);
  label(ctx, "R respawn at the sortie start · ESC mission board",
    W / 2, H * 0.30 + 138, 18, PALETTE.gold, "center", 900);
}
