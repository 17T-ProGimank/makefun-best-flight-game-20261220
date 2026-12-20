// TIDELINE POST — aircraft renderer: chase mail plane + cockpit panel.
// Canvas 2D only; all state arrives via the shared state object.
import { PALETTE, clamp, lerp, headingDeg, compassPoint, fmtInt } from './config.js';

const INK = '#33241a';
function ellipse(ctx, x, y, rx, ry, fill, stroke, lw) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
function poly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function line(ctx, x1, y1, x2, y2, color, lw) {
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

// ------------------------------------------------------------- chase plane
export function drawChasePlane(ctx, W, H, state, t) {
  const p = state.plane;
  const s = W / 1280;                       // wingspan ~265px at 1280 wide
  const cx = W * 0.50;
  const cy = H * 0.75 - clamp(p.pitch || 0, -0.45, 0.45) * 46 * s
    + Math.sin(t * 2.1) * 2.2 * s;          // gentle bob
  const span = 265 * s, half = span / 2;

  // soft shadow far below, offset toward the shade side
  const shY = Math.min(cy + 168 * s, H - 26 * s);
  const shScale = clamp(1.15 - p.alt / 4200, 0.35, 1.1);
  ellipse(ctx, cx + 54 * s, shY, half * 0.92 * shScale, 17 * s * shScale, 'rgba(8,34,52,0.30)');
  ellipse(ctx, cx + 54 * s, shY, half * 0.62 * shScale, 11 * s * shScale, 'rgba(8,34,52,0.22)');

  // exhaust puffs trailing toward viewer
  const thr = clamp(p.throttle || 0, 0, 1);
  for (let i = 0; i < 5; i++) {
    const f = ((t * (0.55 + thr) + i / 5) % 1);
    const px = cx + Math.sin(i * 7.3 + f * 5) * 9 * s + f * 16 * s;
    const py = cy - 74 * s + f * 150 * s;
    ellipse(ctx, px, py, (4 + f * 15) * s, (3 + f * 10) * s, `rgba(255,244,226,${0.20 * (1 - f) * (0.4 + thr)})`);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(clamp(p.bank || 0, -1.1, 1.1) * 0.92);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';

  // horizontal stabilizer (behind fuselage, near viewer)
  poly(ctx, [[-66, 88], [-14, 76], [14, 76], [66, 88], [60, 100], [-60, 100]], '#e8d9ba', INK, 2.4);
  poly(ctx, [[-66, 88], [-46, 84], [-46, 99], [-60, 100]], PALETTE.red);
  poly(ctx, [[66, 88], [46, 84], [46, 99], [60, 100]], '#b03a30');

  // main wing: high wing, dihedral, swept tips; left lit gold, right in shade
  const wingY = -34, tipY = -58;
  poly(ctx, [[-half / s, tipY + 8], [-half / s + 12, tipY - 6], [-16, wingY - 15], [-16, wingY + 17], [-half / s + 26, tipY + 24]],
    '#f6dfae', INK, 2.6);                                    // left (sunlit)
  poly(ctx, [[half / s, tipY + 8], [half / s - 12, tipY - 6], [16, wingY - 15], [16, wingY + 17], [half / s - 26, tipY + 24]],
    '#d9bd8d', INK, 2.6);                                    // right (shade)
  poly(ctx, [[-half / s, tipY + 8], [-half / s + 12, tipY - 6], [-half / s + 44, tipY - 2], [-half / s + 40, tipY + 20]],
    PALETTE.red);                                            // left tip band
  poly(ctx, [[half / s, tipY + 8], [half / s - 12, tipY - 6], [half / s - 44, tipY - 2], [half / s - 40, tipY + 20]],
    '#a83a30');                                              // right tip band
  // wing ribs + aileron hinge lines
  ctx.strokeStyle = 'rgba(120,84,44,0.45)'; ctx.lineWidth = 1.6;
  for (const dir of [-1, 1]) {
    for (let i = 1; i <= 4; i++) {
      const wx = dir * (34 + i * 26), wy = lerp(wingY, tipY, i / 5.2);
      ctx.beginPath(); ctx.moveTo(wx, wy - 12); ctx.lineTo(wx + dir * 5, wy + 15); ctx.stroke();
    }
    line(ctx, dir * 62, wingY + 12, dir * (half / s - 30), tipY + 20, 'rgba(90,60,32,0.6)', 2);
  }
  // roundel-ish mail roundels on wings
  for (const dir of [-1, 1]) {
    ellipse(ctx, dir * 96, wingY - 2, 17, 12, PALETTE.cream, INK, 1.8);
    ellipse(ctx, dir * 96, wingY - 2, 10, 7, PALETTE.red);
    ellipse(ctx, dir * 96, wingY - 2, 4, 3, PALETTE.gold);
  }

  // fuselage: nose (top, far) tapering through cockpit to tail (bottom, near)
  const fus = ctx.createLinearGradient(-30, 0, 30, 0);
  fus.addColorStop(0, '#f9ecc9'); fus.addColorStop(0.5, '#f3ddae'); fus.addColorStop(1, '#d9b57e');
  ctx.beginPath();
  ctx.moveTo(0, -104);
  ctx.bezierCurveTo(17, -98, 24, -72, 25, -38);
  ctx.bezierCurveTo(26, 4, 19, 48, 11, 84);
  ctx.bezierCurveTo(7, 100, 4, 108, 0, 110);
  ctx.bezierCurveTo(-4, 108, -7, 100, -11, 84);
  ctx.bezierCurveTo(-19, 48, -26, 4, -25, -38);
  ctx.bezierCurveTo(-24, -72, -17, -98, 0, -104);
  ctx.closePath(); ctx.fillStyle = fus; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
  // red cheatline sweeping to the tail
  ctx.strokeStyle = PALETTE.red; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-23, -30); ctx.quadraticCurveTo(-20, 30, -8, 92); ctx.stroke();
  ctx.strokeStyle = '#a83a30';
  ctx.beginPath(); ctx.moveTo(23, -30); ctx.quadraticCurveTo(20, 30, 8, 92); ctx.stroke();

  // engine cowling + prop blur disc + spinning arc at the nose
  ellipse(ctx, 0, -96, 17, 13, '#b8452f', INK, 2.2);
  ellipse(ctx, 0, -104, 58, 13, 'rgba(70,50,36,0.20)', 'rgba(70,50,36,0.35)', 1.6);
  ctx.strokeStyle = 'rgba(255,246,226,0.55)'; ctx.lineWidth = 3;
  const pa = t * (9 + thr * 22);
  ctx.beginPath(); ctx.ellipse(0, -104, 56, 12.5, 0, pa, pa + 2.0); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -104, 56, 12.5, 0, pa + Math.PI, pa + Math.PI + 2.0); ctx.stroke();
  ellipse(ctx, 0, -104, 6, 5, '#5a3d24', INK, 1.6);

  // cockpit glass with glint, just behind the wing
  ellipse(ctx, 0, -16, 16, 21, '#33566b', INK, 2.2);
  ellipse(ctx, -5, -24, 6, 10, 'rgba(210,240,250,0.75)');
  line(ctx, 0, -37, 0, 5, 'rgba(20,30,40,0.7)', 2);

  // mail sack bulge + canvas satchel strapped behind the cockpit
  ellipse(ctx, 0, 30, 21, 25, '#b98d57', INK, 2.4);
  ellipse(ctx, -6, 20, 10, 13, 'rgba(255,230,190,0.5)');
  rr(ctx, -19, 34, 38, 20, 6); ctx.fillStyle = '#8a6238'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  line(ctx, -19, 44, 19, 44, '#5f4023', 2.4);
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(-4, 40, 8, 8);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.strokeRect(-4, 40, 8, 8);
  // envelope peeking from the satchel
  ctx.save(); ctx.translate(11, 30); ctx.rotate(0.28);
  ctx.fillStyle = '#fff8e8'; ctx.fillRect(-9, -7, 18, 13);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.strokeRect(-9, -7, 18, 13);
  poly(ctx, [[-9, -7], [0, 1], [9, -7]], null, '#b03a30', 1.4);
  ctx.restore();

  // tail fin with red stripe + registration
  poly(ctx, [[-4, 62], [0, 30], [7, 34], [8, 96], [2, 108], [-5, 100]], '#f3ddae', INK, 2.4);
  poly(ctx, [[-3, 52], [6, 55], [7, 72], [-4, 69]], PALETTE.red);
  ctx.save(); ctx.translate(2, 86); ctx.rotate(Math.PI / 2);
  ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = INK; ctx.fillText('TP-7', 0, 0); ctx.restore();

  // struts: wing to fuselage and gear
  line(ctx, -78, wingY + 10, -20, 26, '#6e4f2e', 3.4);
  line(ctx, 78, wingY + 10, 20, 26, '#5a4026', 3.4);
  line(ctx, -52, wingY + 14, -24, 44, '#6e4f2e', 2.6);
  line(ctx, 52, wingY + 14, 24, 44, '#5a4026', 2.6);

  // fixed gear with wheel spats (retracts upward when gear up)
  const gearF = clamp(p.gear === undefined ? 1 : p.gear, 0, 1);
  if (gearF > 0.04) {
    for (const dir of [-1, 1]) {
      const gx = dir * 34, gy = 30 + gearF * 34;
      line(ctx, dir * 14, 30, gx, gy, '#4a3826', 4);
      line(ctx, dir * 8, 52, gx, gy, '#4a3826', 3);
      ellipse(ctx, gx, gy + 9, 11, 17, dir < 0 ? '#c94a38' : '#a83a30', INK, 2.2); // spat
      ellipse(ctx, gx, gy + 20, 7.5, 7.5, '#2c2622', INK, 1.6);                    // wheel
      ellipse(ctx, gx, gy + 20, 3, 3, '#cbb27e');
    }
  }
  // navigation lights: red left, green right, white tail (blinking)
  const blink = Math.sin(t * 5.2) > -0.2 ? 1 : 0.25;
  ellipse(ctx, -half / s + 4, tipY + 6, 5, 5, `rgba(255,64,52,${blink})`);
  ellipse(ctx, half / s - 4, tipY + 6, 5, 5, `rgba(64,255,140,${blink})`);
  ellipse(ctx, 0, 110, 4, 4, `rgba(255,250,235,${blink})`);
  ctx.restore();
}

// ----------------------------------------------------------------- cockpit
function gauge(ctx, cx, cy, r, label, valueText, frac, opts) {
  const o = opts || {};
  ellipse(ctx, cx, cy, r + 5, r + 5, '#8a6a34', '#4a3418', 2);       // brass bezel
  ellipse(ctx, cx, cy, r, r, '#f7ecd2', INK, 1.6);                   // cream face
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (i / 10) * (a1 - a0), big = i % 5 === 0;
    line(ctx, cx + Math.cos(a) * r * (big ? 0.78 : 0.85), cy + Math.sin(a) * r * (big ? 0.78 : 0.85),
      cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, INK, big ? 2.6 : 1.5);
  }
  if (o.redFrom !== undefined || o.redTo !== undefined) {
    ctx.strokeStyle = PALETTE.red; ctx.lineWidth = r * 0.13;
    const rs = o.redTo !== undefined ? a0 : a0 + o.redFrom * (a1 - a0);
    const re = o.redTo !== undefined ? a0 + o.redTo * (a1 - a0) : a1;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.88, rs, re); ctx.stroke();
  }
  const na = a0 + clamp(frac, 0, 1) * (a1 - a0);
  line(ctx, cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18,
    cx + Math.cos(na) * r * 0.82, cy + Math.sin(na) * r * 0.82, PALETTE.red, 3.4);
  ellipse(ctx, cx, cy, r * 0.11, r * 0.11, '#4a3418');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.max(11, r * 0.30)}px system-ui, sans-serif`; ctx.fillStyle = INK;
  ctx.fillText(valueText, cx, cy + r * 0.52);
  ctx.font = `700 ${Math.max(9, r * 0.21)}px system-ui, sans-serif`; ctx.fillStyle = '#7a5c34';
  ctx.fillText(label, cx, cy - r * 0.52);
}

function attitude(ctx, cx, cy, r, pitch, bank) {
  ellipse(ctx, cx, cy, r + 6, r + 6, '#8a6a34', '#4a3418', 2);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-clamp(bank || 0, -1.2, 1.2));
  const py = clamp(pitch || 0, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#7db6cf'; ctx.fillRect(-r * 1.6, -r * 1.6 + py, r * 3.2, r * 1.6);
  ctx.fillStyle = '#9a6b42'; ctx.fillRect(-r * 1.6, py, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff6e2'; ctx.fillRect(-r * 1.6, py - 1.6, r * 3.2, 3.2);
  ctx.strokeStyle = 'rgba(255,246,226,0.85)'; ctx.lineWidth = 2;
  for (const k of [-2, -1, 1, 2]) {
    const wHalf = (k % 2 === 0 ? 0.42 : 0.26) * r;
    ctx.beginPath(); ctx.moveTo(-wHalf, py + k * r * 0.24); ctx.lineTo(wHalf, py + k * r * 0.24); ctx.stroke();
  }
  ctx.restore();
  // fixed aircraft symbol
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ellipse(ctx, cx, cy, 3.6, 3.6, PALETTE.gold);
  ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#7a5c34';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('ATTITUDE', cx, cy + r + 16);
}

function lamp(ctx, cx, cy, r, label, color, on) {
  ellipse(ctx, cx, cy, r + 3, r + 3, '#4a3418');
  ellipse(ctx, cx, cy, r, r, on ? color : 'rgba(90,76,60,0.55)');
  if (on) ellipse(ctx, cx - r * 0.3, cy - r * 0.3, r * 0.34, r * 0.34, 'rgba(255,255,255,0.75)');
  ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = on ? '#ffe9b8' : 'rgba(240,225,195,0.55)';
  ctx.fillText(label, cx, cy + r + 6);
}

export function drawCockpit(ctx, W, H, state, t) {
  const p = state.plane;
  const panelY = H * 0.70;
  // windscreen pillars + top frame
  const frame = '#3a2c20', frameLit = '#57402c';
  poly(ctx, [[0, 0], [W * 0.055, 0], [W * 0.135, panelY + 6], [0, panelY + 30]], frame);
  poly(ctx, [[W, 0], [W * 0.945, 0], [W * 0.865, panelY + 6], [W, panelY + 30]], frame);
  poly(ctx, [[0, 0], [W, 0], [W, H * 0.045], [W * 0.80, H * 0.062], [W * 0.20, H * 0.062], [0, H * 0.045]], frame);
  line(ctx, W * 0.055, 0, W * 0.135, panelY + 6, frameLit, 3);
  line(ctx, W * 0.945, 0, W * 0.865, panelY + 6, frameLit, 3);
  // glass glints
  poly(ctx, [[W * 0.16, H * 0.07], [W * 0.30, H * 0.07], [W * 0.20, panelY], [W * 0.145, panelY]], 'rgba(220,242,250,0.07)');
  poly(ctx, [[W * 0.74, H * 0.07], [W * 0.82, H * 0.07], [W * 0.86, panelY], [W * 0.80, panelY]], 'rgba(220,242,250,0.06)');

  // subtle gunsight-style reticle at the aiming point
  const rcx = W / 2, rcy = H * 0.40 + clamp(p.pitch || 0, -0.5, 0.5) * 110;
  ctx.strokeStyle = 'rgba(255,240,200,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(rcx, rcy, 34, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(rcx, rcy, 3, 0, Math.PI * 2); ctx.stroke();
  for (const [dx, dy] of [[-52, 0], [52, 0], [0, -52], [0, 52]]) {
    line(ctx, rcx + dx * 0.72, rcy + dy * 0.72, rcx + dx, rcy + dy, 'rgba(255,240,200,0.55)', 2);
  }

  // instrument panel body with curved glareshield top
  const pg = ctx.createLinearGradient(0, panelY, 0, H);
  pg.addColorStop(0, '#4c3a28'); pg.addColorStop(0.18, '#3a2c20'); pg.addColorStop(1, '#241a12');
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = '#6e5232'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 26); ctx.stroke();
  // rivets along the glareshield
  for (let i = 0; i <= 24; i++) {
    const f = i / 24, x = f * W;
    const y = (1 - f) * (1 - f) * (panelY + 26) + 2 * (1 - f) * f * (panelY - 34) + f * f * (panelY + 26);
    ellipse(ctx, x, y + 12, 3, 3, '#8a6a42');
    ellipse(ctx, x - 1, y + 11, 1.2, 1.2, '#d9b57e');
  }
  // warm gauge lighting wash
  const wash = ctx.createRadialGradient(W / 2, panelY + 90, 60, W / 2, panelY + 90, W * 0.52);
  wash.addColorStop(0, 'rgba(255,190,110,0.16)'); wash.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, panelY - 30, W, H - panelY + 30);

  const gy = panelY + (H - panelY) * 0.46;
  const gr = Math.min(62, (H - panelY) * 0.30);
  // main gauges: airspeed | attitude | altimeter | VSI
  gauge(ctx, W * 0.335, gy, gr, 'AIRSPEED KT', String(Math.round(p.speed)), p.speed / 220, { redFrom: 0.86 });
  attitude(ctx, W * 0.475, gy, gr * 1.08, p.pitch, p.bank);
  gauge(ctx, W * 0.615, gy, gr, 'ALTITUDE FT', fmtInt(Math.round(p.alt)), (p.alt % 1000) / 1000);
  gauge(ctx, W * 0.735, gy, gr * 0.82, 'VERT FPM', fmtInt(Math.round(p.vs || 0)), 0.5 + clamp((p.vs || 0) / 4000, -0.5, 0.5));
  // small gauges: fuel + hull (left cluster)
  gauge(ctx, W * 0.185, gy - gr * 0.52, gr * 0.58, 'FUEL', `${Math.round(clamp(p.fuel, 0, 1) * 100)}%`, clamp(p.fuel, 0, 1), { redTo: 0.18 });
  gauge(ctx, W * 0.185, gy + gr * 0.78, gr * 0.58, 'HULL', `${Math.round(clamp(p.hull, 0, 1) * 100)}%`, clamp(p.hull, 0, 1));
  // compass card (right of VSI)
  const ccx = W * 0.845, ccy = gy - gr * 0.30, cr = gr * 0.72;
  ellipse(ctx, ccx, ccy, cr + 5, cr + 5, '#8a6a34', '#4a3418', 2);
  ellipse(ctx, ccx, ccy, cr, cr, '#2e3a4a', INK, 1.6);
  ctx.save(); ctx.translate(ccx, ccy); ctx.rotate(-p.heading);
  ctx.font = `800 ${Math.max(12, cr * 0.42)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [txt, a, col] of [['N', 0, '#ff8a76'], ['E', Math.PI / 2, '#f3e2c2'], ['S', Math.PI, '#f3e2c2'], ['W', -Math.PI / 2, '#f3e2c2']]) {
    ctx.fillStyle = col;
    ctx.fillText(txt, Math.sin(a) * cr * 0.66, -Math.cos(a) * cr * 0.66);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(ctx, Math.sin(a) * cr * 0.84, -Math.cos(a) * cr * 0.84,
      Math.sin(a) * cr * 0.96, -Math.cos(a) * cr * 0.96, 'rgba(243,226,194,0.8)', 2);
  }
  ctx.restore();
  poly(ctx, [[ccx - 6, ccy - cr - 9], [ccx + 6, ccy - cr - 9], [ccx, ccy - cr + 3]], PALETTE.gold);
  ctx.font = '800 13px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(`${String(Math.round(headingDeg(p.heading))).padStart(3, '0')}° ${compassPoint(p.heading)}`, ccx, ccy + cr + 9);

  // warning / status lamps along the glareshield
  const lampY = panelY + 34;
  lamp(ctx, W * 0.30, lampY, 11, 'STALL', '#ff4438', !!p.stalled && Math.sin(t * 9) > -0.4);
  lamp(ctx, W * 0.375, lampY, 11, 'FLARE', '#ffb02e', !!(state.flare && state.flare.prompt));
  lamp(ctx, W * 0.45, lampY, 11, 'THERMAL', '#ffd24a', !!(state.thermal && state.thermal.inside));
  lamp(ctx, W * 0.525, lampY, 11, 'GEAR', '#4ade80', (p.gear === undefined ? 1 : p.gear) > 0.5);
  lamp(ctx, W * 0.60, lampY, 11, 'FUEL', '#ff7a4e', clamp(p.fuel, 0, 1) < 0.18 && Math.sin(t * 6) > -0.4);

  // throttle quadrant (left)
  const tqx = W * 0.085, tqTop = panelY + 52, tqBot = H - 34;
  rr(ctx, tqx - 26, tqTop - 14, 52, tqBot - tqTop + 28, 12);
  ctx.fillStyle = '#2c2016'; ctx.fill(); ctx.strokeStyle = '#6e5232'; ctx.lineWidth = 2; ctx.stroke();
  line(ctx, tqx, tqTop, tqx, tqBot, '#120d08', 9);
  for (let i = 0; i <= 4; i++) {
    const y = lerp(tqBot, tqTop, i / 4);
    line(ctx, tqx - 15, y, tqx + 15, y, 'rgba(243,226,194,0.5)', 2);
  }
  const knobY = lerp(tqBot, tqTop, clamp(p.throttle || 0, 0, 1));
  line(ctx, tqx, tqBot, tqx, knobY, '#8a6a42', 5);
  ellipse(ctx, tqx, knobY, 15, 12, PALETTE.red, INK, 2.2);
  ellipse(ctx, tqx - 4, knobY - 4, 5, 4, 'rgba(255,255,255,0.55)');
  ctx.font = '800 11px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillText('THR', tqx, tqTop - 18);

  // paper route card clipped to the right of the panel
  ctx.save();
  ctx.translate(W * 0.945, panelY + (H - panelY) * 0.52); ctx.rotate(0.035);
  const cw = 150, ch = Math.min(168, (H - panelY) * 0.86);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, -cw / 2 + 4, -ch / 2 + 6, cw, ch, 6); ctx.fill();
  rr(ctx, -cw / 2, -ch / 2, cw, ch, 6); ctx.fillStyle = PALETTE.paper; ctx.fill();
  ctx.strokeStyle = '#b89a6a'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#8a6a42'; rr(ctx, -18, -ch / 2 - 7, 36, 16, 5); ctx.fill(); // clip
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = '800 13px Georgia, serif'; ctx.fillStyle = PALETTE.red;
  ctx.fillText('ROUTE CARD', -cw / 2 + 12, -ch / 2 + 14);
  ctx.strokeStyle = 'rgba(150,120,80,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(-cw / 2 + 12, -ch / 2 + 52 + i * 21); ctx.lineTo(cw / 2 - 12, -ch / 2 + 52 + i * 21); ctx.stroke();
  }
  ctx.font = '600 12.5px Georgia, serif'; ctx.fillStyle = INK;
  const obj = (state.objective && state.objective.label) || 'Deliver the mail';
  const words = obj.split(' '); let lineTxt = '', ly = -ch / 2 + 36;
  for (const word of words) {
    if ((lineTxt + ' ' + word).trim().length > 19 && lineTxt) {
      ctx.fillText(lineTxt, -cw / 2 + 12, ly); ly += 21; lineTxt = word;
      if (ly > ch / 2 - 52) break;
    } else lineTxt = (lineTxt + ' ' + word).trim();
  }
  if (lineTxt && ly <= ch / 2 - 52) ctx.fillText(lineTxt, -cw / 2 + 12, ly);
  ctx.font = '800 13px system-ui, sans-serif'; ctx.fillStyle = '#7a4a2c';
  ctx.fillText(`POSTMARKS ${(state.postmarks || []).length}/20`, -cw / 2 + 12, ch / 2 - 30);
  ctx.restore();

  // mail sack corner bottom-left, spilling envelopes
  ellipse(ctx, W * 0.035, H + 6, 86, 62, '#b98d57', INK, 2.4);
  ellipse(ctx, W * 0.035, H - 34, 58, 26, '#8a6238', INK, 2);
  for (const [ex, ey, rot] of [[0.055, -52, -0.3], [0.085, -40, 0.22]]) {
    ctx.save(); ctx.translate(W * ex, H + ey); ctx.rotate(rot);
    ctx.fillStyle = '#fff8e8'; ctx.fillRect(-21, -13, 42, 27);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.strokeRect(-21, -13, 42, 27);
    poly(ctx, [[-21, -13], [0, 2], [21, -13]], null, PALETTE.red, 1.6);
    ctx.restore();
  }
}
