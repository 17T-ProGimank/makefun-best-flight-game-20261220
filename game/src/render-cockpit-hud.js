// Instruments and HUD: big ALT / SPD / HDG numerals that survive thumbnail
// size, throttle/fuel/hull bars, wind arrow, combo and objective banner,
// plus the full cockpit with lit gauges and a compass tape.
import { PALETTE, clamp, label, panel, formatClock, formatHeading, wrapDegrees } from "./config.js";
import { drawMinimap } from "./minimap.js";

export function drawHud(ctx, W, H, state) {
  const { plane, sortie, score, objective, objectiveIndex, objectives, elapsed, view } = state;
  drawPrimaryInstruments(ctx, plane);
  drawObjectiveBanner(ctx, W, state);
  drawScorePanel(ctx, W, state);
  if (view === "chase") {
    drawSystemsPanel(ctx, H, plane);
    const mapSize = Math.min(238, H * 0.31);
    drawMinimap(ctx, W - mapSize - 16, H - mapSize - 46, mapSize, plane,
      objectives, objectiveIndex, state.routeRings);
  }
  drawCompassTape(ctx, W, plane);
  if (plane.stalled) drawStallWarning(ctx, W, H, state.time);
  if (state.flash) drawFlashMessage(ctx, W, H, state.flash);
  label(ctx, `${sortie.name} · ${view === "chase" ? "CHASE" : "COCKPIT"} · C view · H help`,
    18, H - 18, 14, "rgba(255,247,224,0.92)", "left", 700);
  void objective; void elapsed;
}

function bigInstrument(ctx, x, y, title, value, unit, colour) {
  panel(ctx, x, y, 122, 86);
  label(ctx, title, x + 61, y + 19, 15, PALETTE.muted, "center", 900);
  label(ctx, value, x + 58, y + 52, 37, colour, "center", 900);
  label(ctx, unit, x + 106, y + 68, 12, PALETTE.muted, "center", 800);
}

function drawPrimaryInstruments(ctx, plane) {
  bigInstrument(ctx, 16, 16, "ALTITUDE", String(Math.round(plane.altFt)), "FT",
    plane.altFt < 320 ? "#ff9f2e" : "#ffffff");
  bigInstrument(ctx, 146, 16, "AIRSPEED", String(Math.round(plane.speedKt)), "KT",
    plane.stalled ? PALETTE.red : "#ffffff");
  bigInstrument(ctx, 276, 16, "HEADING", `${formatHeading(plane.heading)}°`, "",
    "#ffffff");
  // Vertical speed chip under the trio.
  panel(ctx, 16, 112, 382, 44);
  const vs = Math.round(plane.verticalFpm / 10) * 10;
  label(ctx, `VERT ${vs >= 0 ? "+" : ""}${vs} FPM`, 108, 134, 18,
    vs < -900 ? PALETTE.red : PALETTE.teal, "center", 900);
  label(ctx, `PITCH ${Math.round(plane.pitchDeg)}°  BANK ${Math.round(plane.rollDeg)}°`,
    292, 134, 17, PALETTE.cream, "center", 800);
}

function drawObjectiveBanner(ctx, W, state) {
  const { objective, objectiveIndex, objectives, sortie } = state;
  const w = Math.min(500, W * 0.40), x = W / 2 - w / 2 + 24;
  panel(ctx, x, 16, w, 86, "rgba(64,42,6,0.86)");
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(x, 16, w, 86, 12); ctx.stroke();
  label(ctx, `OBJECTIVE ${Math.min(objectiveIndex + 1, objectives.length)}/${objectives.length} · ${sortie.name.toUpperCase()}`,
    x + w / 2, 38, 14, PALETTE.gold, "center", 900);
  label(ctx, objective ? objective.label : "Sortie complete", x + w / 2, 70, 23, "#ffffff", "center", 900);
}

function drawScorePanel(ctx, W, state) {
  const { score, elapsed, sortie, plane } = state;
  const x = W - 300;
  panel(ctx, x, 16, 284, 118);
  label(ctx, "SCORE", x + 70, 38, 15, PALETTE.muted, "center", 900);
  label(ctx, score.points.toLocaleString("en-US"), x + 128, 72, 36, PALETTE.gold, "center", 900);
  label(ctx, `COMBO ×${score.combo.toFixed(1)}`, x + 64, 110, 19,
    score.combo >= 3 ? PALETTE.teal : PALETTE.cream, "center", 900);
  const par = sortie.parSeconds ? ` / PAR ${formatClock(sortie.parSeconds)}` : "";
  label(ctx, `${formatClock(elapsed)}${par}`, x + 202, 110, 17, PALETTE.cream, "center", 800);
  // Wind arrow: points where the wind pushes you, relative to nose.
  const rel = ((plane.windFromDeg + 180 - plane.heading) * Math.PI) / 180;
  const wx = x + 248, wy = 44;
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(rel);
  ctx.fillStyle = "#7cc7ff";
  ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8);
  ctx.closePath(); ctx.fill(); ctx.restore();
  label(ctx, `WIND ${plane.windKt}KT`, wx, wy + 26, 11, "#7cc7ff", "center", 800);
}

function bar(ctx, x, y, w, frac, colour, title, valueText) {
  label(ctx, title, x, y, 15, PALETTE.muted, "left", 900);
  label(ctx, valueText, x + w, y, 15, "#ffffff", "right", 900);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.roundRect(x, y + 11, w, 17, 8); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x, y + 11, Math.max(14, w * clamp(frac, 0, 1)), 17, 8); ctx.fill();
  }
}

function drawSystemsPanel(ctx, H, plane) {
  const y = H - 196;
  panel(ctx, 16, y, 300, 158);
  bar(ctx, 34, y + 26, 264, plane.throttle, PALETTE.amber, "THROTTLE",
    `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, 34, y + 78, 264, plane.fuel / 100,
    plane.fuel < 22 ? PALETTE.red : PALETTE.teal, "FUEL", `${Math.round(plane.fuel)}%`);
  bar(ctx, 34, y + 130, 264, plane.hull / 100,
    plane.hull < 35 ? PALETTE.red : "#57d98a", "HULL", `${Math.round(plane.hull)}%`);
}

export function drawCompassTape(ctx, W, plane) {
  const w = Math.min(470, W * 0.38), x = W / 2 - w / 2 + 24, y = 112;
  panel(ctx, x, y, w, 42);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 34, 8); ctx.clip();
  for (let deg = -70; deg <= 70; deg += 10) {
    const heading = wrapDegrees(Math.round((plane.heading + deg) / 10) * 10);
    const offset = ((heading - plane.heading + 540) % 360) - 180;
    const tx = x + w / 2 + (offset / 70) * (w / 2);
    const cardinal = { 0: "N", 90: "E", 180: "S", 270: "W" }[heading];
    ctx.strokeStyle = cardinal ? PALETTE.gold : "rgba(255,255,255,0.65)";
    ctx.lineWidth = cardinal ? 3 : 1.6;
    ctx.beginPath(); ctx.moveTo(tx, y + 8); ctx.lineTo(tx, y + (cardinal ? 22 : 17)); ctx.stroke();
    label(ctx, cardinal ?? String(heading / 10).padStart(2, "0"), tx, y + 31,
      cardinal ? 17 : 13, cardinal ? PALETTE.gold : PALETTE.cream, "center", 900);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath(); ctx.moveTo(x + w / 2 - 9, y + 2); ctx.lineTo(x + w / 2 + 9, y + 2);
  ctx.lineTo(x + w / 2, y + 15); ctx.closePath(); ctx.fill();
}

function drawStallWarning(ctx, W, H, time) {
  if (Math.floor(time * 3.2) % 2 === 0) return;
  panel(ctx, W / 2 - 190, H * 0.30, 380, 64, "rgba(120,18,12,0.88)");
  label(ctx, "⚠ STALL — NOSE DOWN, POWER UP", W / 2, H * 0.30 + 32, 24, "#ffffff", "center", 900);
}

function drawFlashMessage(ctx, W, H, flash) {
  const alpha = clamp(flash.ttl / 0.6, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  label(ctx, flash.text, W / 2, H * 0.27, 42, flash.colour ?? PALETTE.gold, "center", 900);
  if (flash.sub) label(ctx, flash.sub, W / 2, H * 0.27 + 40, 21, "#ffffff", "center", 800);
  ctx.restore();
}

// ---------- Cockpit ----------
export function drawCockpit(ctx, W, H, plane, time) {
  drawWindshieldFrame(ctx, W, H);
  const dashY = H * 0.635;
  const grad = ctx.createLinearGradient(0, dashY, 0, H);
  grad.addColorStop(0, "#2b3d49"); grad.addColorStop(0.25, "#182832"); grad.addColorStop(1, "#0c1821");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, dashY + 46);
  ctx.quadraticCurveTo(W / 2, dashY - 58, W, dashY + 46);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(160,235,255,0.4)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, dashY + 46);
  ctx.quadraticCurveTo(W / 2, dashY - 58, W, dashY + 46); ctx.stroke();
  // Nose cowl in the middle of the view.
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath(); ctx.ellipse(W / 2, dashY + 34, W * 0.085, 44, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.24)";
  ctx.beginPath(); ctx.ellipse(W / 2 - W * 0.03, dashY + 8, W * 0.035, 16, -0.4, 0, 7); ctx.fill();
  label(ctx, "TIDELINE POST · TP-07", W / 2, dashY + 52, 16, PALETTE.gold, "center", 900);

  const cy = dashY + (H - dashY) * 0.60;
  const r = Math.min(82, H * 0.105);
  drawAttitudeGauge(ctx, W * 0.335, cy, r, plane);
  drawDialGauge(ctx, W * 0.165, cy, r, "AIRSPEED KT", plane.speedKt, 0, 240,
    plane.stalled ? PALETTE.red : PALETTE.teal);
  drawDialGauge(ctx, W * 0.505, cy, r, "ALTITUDE FT", plane.altFt, 0, 6000, "#ffffff");
  drawDialGauge(ctx, W * 0.665, cy, r * 0.82, "VERT FPM", plane.verticalFpm, -2000, 2000, "#7cc7ff");
  drawFuelHullGauges(ctx, W * 0.815, cy, r * 0.82, plane);
  drawThrottleQuadrant(ctx, W * 0.935, cy, r, plane);
  drawWarningLights(ctx, W, dashY, plane, time);
  drawYoke(ctx, W, H, plane);
}

function drawWindshieldFrame(ctx, W, H) {
  ctx.strokeStyle = "#101e28"; ctx.lineWidth = Math.max(18, W * 0.02); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-8, H * 0.72); ctx.lineTo(W * 0.10, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W + 8, H * 0.72); ctx.lineTo(W * 0.90, -8); ctx.stroke();
  ctx.lineWidth = Math.max(13, W * 0.014);
  ctx.beginPath(); ctx.moveTo(W * 0.10, 6); ctx.quadraticCurveTo(W / 2, H * 0.055, W * 0.90, 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H * 0.075); ctx.stroke();
  // Sun visor tint at the top.
  ctx.fillStyle = "rgba(20,60,90,0.20)"; ctx.fillRect(0, 0, W, H * 0.07);
}

function gaugeFace(ctx, x, y, r, title) {
  ctx.fillStyle = "#0a141c";
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = "#5f7d8e"; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = "rgba(255,201,60,0.75)"; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(x, y, r - 6, 0, 7); ctx.stroke();
  label(ctx, title, x, y + r * 0.58, Math.max(12, r * 0.17), PALETTE.muted, "center", 900);
}

function drawDialGauge(ctx, x, y, r, title, value, min, max, colour) {
  gaugeFace(ctx, x, y, r, title);
  const start = Math.PI * 0.78, sweep = Math.PI * 1.44;
  for (let i = 0; i <= 10; i++) {
    const a = start + (i / 10) * sweep;
    ctx.strokeStyle = i > 8 ? PALETTE.red : "#d9ecf4"; ctx.lineWidth = i % 5 === 0 ? 3.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (i % 2 === 0) {
      const tickValue = Math.round(min + ((max - min) * i) / 10);
      label(ctx, String(tickValue >= 1000 ? `${tickValue / 1000}k` : tickValue),
        x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62,
        Math.max(11, r * 0.16), PALETTE.cream, "center", 800);
    }
  }
  const frac = clamp((value - min) / (max - min), 0, 1);
  const a = start + frac * sweep;
  ctx.strokeStyle = colour; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84); ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
  label(ctx, String(Math.round(value)), x, y + r * 0.30, Math.max(16, r * 0.26), colour, "center", 900);
}

function drawAttitudeGauge(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, "HORIZON");
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 9, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate((-plane.rollDeg * Math.PI) / 180);
  const pitchPx = clamp(plane.pitchDeg * 2.4, -r * 0.8, r * 0.8);
  ctx.fillStyle = "#3d9fd6"; ctx.fillRect(-r, -r, r * 2, r + pitchPx);
  ctx.fillStyle = "#8a5f3a"; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.lineWidth = 2;
  for (const off of [-34, -17, 17, 34]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.32, pitchPx + off);
    ctx.lineTo(r * 0.32, pitchPx + off); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.18, y);
  ctx.lineTo(x, y + r * 0.14); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fill();
}

function drawFuelHullGauges(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, "FUEL · HULL");
  const arc = (frac, radius, colour) => {
    ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.arc(x, y, radius, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.beginPath(); ctx.arc(x, y, radius, Math.PI * 0.8,
      Math.PI * 0.8 + clamp(frac, 0, 1) * Math.PI * 1.4); ctx.stroke();
  };
  arc(plane.fuel / 100, r * 0.74, plane.fuel < 22 ? PALETTE.red : PALETTE.teal);
  arc(plane.hull / 100, r * 0.48, plane.hull < 35 ? PALETTE.red : "#57d98a");
  label(ctx, `F ${Math.round(plane.fuel)}%`, x, y - r * 0.14, Math.max(14, r * 0.22), PALETTE.teal, "center", 900);
  label(ctx, `H ${Math.round(plane.hull)}%`, x, y + r * 0.16, Math.max(14, r * 0.22), "#57d98a", "center", 900);
}

function drawThrottleQuadrant(ctx, x, y, r, plane) {
  panel(ctx, x - 44, y - r, 88, r * 2, "rgba(10,24,34,0.92)");
  label(ctx, "THR", x, y - r + 20, 15, PALETTE.muted, "center", 900);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.roundRect(x - 11, y - r + 40, 22, r * 2 - 86, 10); ctx.fill();
  const travel = r * 2 - 86;
  const knobY = y - r + 40 + travel * (1 - plane.throttle);
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.roundRect(x - 26, knobY - 13, 52, 26, 9); ctx.fill();
  label(ctx, `${Math.round(plane.throttle * 100)}%`, x, y + r - 22, 17, PALETTE.amber, "center", 900);
}

function drawWarningLights(ctx, W, dashY, plane, time) {
  const lights = [
    ["STALL", plane.stalled, PALETTE.red],
    ["FUEL LOW", plane.fuel < 22, PALETTE.amber],
    ["HULL", plane.hull < 45, PALETTE.red],
    ["GEAR ▼", true, "#57d98a"],
  ];
  lights.forEach(([text, on, colour], i) => {
    const x = W / 2 - 210 + i * 108, y = dashY + 60;
    const lit = on && (text !== "STALL" || Math.floor(time * 3) % 2 === 0);
    ctx.fillStyle = lit ? colour : "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.roundRect(x, y, 96, 30, 8); ctx.fill();
    label(ctx, text, x + 48, y + 15, 14, lit ? "#10222e" : PALETTE.muted, "center", 900);
  });
}

function drawYoke(ctx, W, H, plane) {
  const x = W / 2, y = H * 0.995;
  ctx.save(); ctx.translate(x, y);
  ctx.rotate((plane.rollDeg * Math.PI) / 180 * 0.8);
  ctx.strokeStyle = "#0a141c"; ctx.lineWidth = 17; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 26, 92, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.strokeStyle = "#31485a"; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(0, 26, 92, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.fillStyle = "#182832";
  ctx.beginPath(); ctx.roundRect(-34, -34, 68, 42, 12); ctx.fill();
  label(ctx, "TP", 0, -13, 19, PALETTE.gold, "center", 900);
  ctx.restore();
}
