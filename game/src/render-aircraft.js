// The Tideline Post mail plane, drawn large in chase view: cream fuselage,
// red-and-teal livery, spinning prop disc, banking wings and a tail that
// shows every roll and pitch input at a glance.
import { PALETTE, clamp } from "./config.js";

export function drawChaseAircraft(ctx, W, H, plane, time, shake = 0) {
  const cx = W / 2 + Math.sin(time * 31) * shake * 7;
  const cy = H * 0.695 - plane.pitchDeg * 2.1 + Math.cos(time * 27) * shake * 6;
  const s = Math.min(W, H) / 800 * 1.14;          // deliberately huge in frame
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((plane.rollDeg * Math.PI) / 180 * 0.92);
  ctx.scale(s, s);
  drawPropDisc(ctx, plane, time);
  drawWing(ctx, -1, plane); drawWing(ctx, 1, plane);
  drawFuselage(ctx, plane);
  drawTail(ctx, plane);
  drawCanopyAndPilot(ctx);
  drawLiveryDetails(ctx, plane);
  ctx.restore();
  drawWingtipTrails(ctx, W, H, plane, time);
}

function drawPropDisc(ctx, plane, time) {
  // Nose is up-frame in chase view; the blurred disc sits ahead of the cowl.
  const spin = time * (14 + plane.throttle * 46);
  ctx.save(); ctx.translate(0, -148);
  ctx.fillStyle = "rgba(230,244,250,0.20)";
  ctx.beginPath(); ctx.ellipse(0, 0, 118, 30, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 118, 30, 0, 0, 7); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.strokeStyle = "rgba(40,48,56,0.55)"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 27); ctx.stroke();
  }
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.beginPath(); ctx.ellipse(0, 0, 17, 12, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawWing(ctx, side, plane) {
  const flex = clamp(Math.abs(plane.rollDeg) * 0.35, 0, 16) * (side * plane.rollDeg > 0 ? 1 : -0.4);
  const grad = ctx.createLinearGradient(side * 30, 0, side * 300, 0);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.7, PALETTE.planeBody);
  grad.addColorStop(1, "#d9d2bd");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(side * 26, -34);
  ctx.quadraticCurveTo(side * 180, -52 - flex, side * 302, -30 - flex);
  ctx.quadraticCurveTo(side * 318, -8 - flex, side * 296, 14 - flex);
  ctx.quadraticCurveTo(side * 170, 34, side * 30, 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(20,60,80,0.45)"; ctx.lineWidth = 2.4; ctx.stroke();
  // Red tip band + teal stripe + aileron hinge line.
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.beginPath();
  ctx.moveTo(side * 252, -38 - flex); ctx.lineTo(side * 302, -30 - flex);
  ctx.lineTo(side * 296, 14 - flex); ctx.lineTo(side * 248, 20 - flex);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.planeStripe; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(side * 60, 8);
  ctx.quadraticCurveTo(side * 180, -6 - flex * 0.7, side * 246, -4 - flex); ctx.stroke();
  ctx.strokeStyle = "rgba(20,60,80,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(side * 120, 22);
  ctx.quadraticCurveTo(side * 220, 16 - flex, side * 292, 8 - flex); ctx.stroke();
  // Navigation light: red port, green starboard, blinking strobe.
  const light = side < 0 ? "#ff4b3e" : "#37e08b";
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(side * 300, -8 - flex, 7, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.arc(side * 300, -8 - flex, 3, 0, 7); ctx.fill();
  // Underwing mail pod on the starboard side.
  if (side > 0) {
    ctx.fillStyle = "#e8b96a";
    ctx.beginPath(); ctx.ellipse(150, 34, 52, 17, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#a8742c"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = "#7a4a21"; ctx.font = "900 15px Verdana"; ctx.textAlign = "center";
    ctx.fillText("MAIL", 150, 40);
  }
}

function drawFuselage(ctx, plane) {
  const grad = ctx.createLinearGradient(-46, 0, 46, 0);
  grad.addColorStop(0, "#cfc7ae"); grad.addColorStop(0.32, "#ffffff");
  grad.addColorStop(0.62, PALETTE.planeBody); grad.addColorStop(1, "#b9b096");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -158);
  ctx.quadraticCurveTo(40, -140, 44, -70);
  ctx.quadraticCurveTo(46, 30, 30, 118);
  ctx.quadraticCurveTo(18, 168, 0, 176);
  ctx.quadraticCurveTo(-18, 168, -30, 118);
  ctx.quadraticCurveTo(-46, 30, -44, -70);
  ctx.quadraticCurveTo(-40, -140, 0, -158);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(20,60,80,0.5)"; ctx.lineWidth = 2.6; ctx.stroke();
  // Engine cowl ring and exhaust stubs.
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath(); ctx.ellipse(0, -132, 39, 24, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#0d4a5a";
  ctx.beginPath(); ctx.ellipse(0, -138, 27, 15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#5a4632";
  ctx.fillRect(-46, -96, 10, 26); ctx.fillRect(36, -96, 10, 26);
  void plane;
}

function drawTail(ctx, plane) {
  // Horizontal stabiliser.
  ctx.fillStyle = PALETTE.planeBody;
  ctx.beginPath();
  ctx.moveTo(-112, 150); ctx.quadraticCurveTo(0, 128, 112, 150);
  ctx.quadraticCurveTo(116, 172, 96, 178);
  ctx.quadraticCurveTo(0, 162, -96, 178);
  ctx.quadraticCurveTo(-116, 172, -112, 150);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(20,60,80,0.45)"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.fillRect(-112, 146, 26, 28); ctx.fillRect(86, 146, 26, 28);
  // Vertical fin with the post horn roundel.
  const rudder = clamp(plane.rollDeg * 0.5, -22, 22);
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath();
  ctx.moveTo(-7, 176); ctx.quadraticCurveTo(-12, 96, 2 + rudder * 0.3, 74);
  ctx.quadraticCurveTo(26 + rudder, 84, 24 + rudder * 0.6, 140);
  ctx.quadraticCurveTo(16, 172, 8, 176);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(10,40,55,0.6)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(8 + rudder * 0.4, 116, 15, 0, 7); ctx.fill();
  ctx.fillStyle = "#7a4a21"; ctx.font = "900 16px Verdana"; ctx.textAlign = "center";
  ctx.fillText("✉", 8 + rudder * 0.4, 122);
}

function drawCanopyAndPilot(ctx) {
  const grad = ctx.createLinearGradient(-26, -90, 26, -10);
  grad.addColorStop(0, "rgba(190,235,255,0.95)");
  grad.addColorStop(0.5, "rgba(90,170,215,0.9)");
  grad.addColorStop(1, "rgba(35,95,140,0.95)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -104);
  ctx.quadraticCurveTo(30, -92, 29, -44);
  ctx.quadraticCurveTo(27, 2, 0, 12);
  ctx.quadraticCurveTo(-27, 2, -29, -44);
  ctx.quadraticCurveTo(-30, -92, 0, -104);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(15,50,70,0.75)"; ctx.lineWidth = 3; ctx.stroke();
  // Pilot helmet and scarf, visible through the glass.
  ctx.fillStyle = "#8a5a3a"; ctx.beginPath(); ctx.arc(0, -52, 14, 0, 7); ctx.fill();
  ctx.fillStyle = "#f2e3c2"; ctx.beginPath(); ctx.arc(0, -58, 14.5, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = PALETTE.planeTrim; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(8, -40); ctx.quadraticCurveTo(26, -24, 20, -4); ctx.stroke();
  // Glass shine.
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-16, -88); ctx.quadraticCurveTo(-20, -52, -13, -22); ctx.stroke();
  ctx.strokeStyle = "rgba(15,50,70,0.55)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-29, -44); ctx.lineTo(29, -44); ctx.stroke();
}

function drawLiveryDetails(ctx, plane) {
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.beginPath();
  ctx.moveTo(-43, 44); ctx.quadraticCurveTo(0, 30, 43, 44);
  ctx.lineTo(40, 66); ctx.quadraticCurveTo(0, 52, -40, 66);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.font = "900 17px Verdana"; ctx.textAlign = "center";
  ctx.fillText("TIDELINE POST", 0, 62);
  ctx.fillStyle = PALETTE.planeStripe; ctx.font = "800 13px Verdana";
  ctx.fillText("TP-07 · MAIL · RESCUE", 0, 96);
  // Fixed gear with spats, always down on a bush mail plane.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#3c4a55"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(side * 26, 52); ctx.lineTo(side * 58, 104); ctx.stroke();
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath(); ctx.ellipse(side * 62, 112, 15, 26, side * 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = "#22282e";
    ctx.beginPath(); ctx.ellipse(side * 62, 128, 11, 15, 0, 0, 7); ctx.fill();
  }
  void plane;
}

function drawWingtipTrails(ctx, W, H, plane, time) {
  if (Math.abs(plane.rollDeg) < 24 && plane.speedKt < 175) return;
  ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 3; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const startX = W / 2 + side * Math.min(W, H) * 0.56;
    const startY = H * 0.66 + side * plane.rollDeg * 3.2;
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(startX + side * 60, startY + 90 + Math.sin(time * 3 + side) * 12,
      startX + side * 30, startY + 190);
    ctx.stroke();
  }
}
