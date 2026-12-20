// TIDELINE POST — HUD renderer. Decluttered: big readouts, paper chips,
// heading tape, minimap chart, toasts and flight warnings. Canvas 2D only.
import { PALETTE, clamp, fmtInt, headingDeg, compassPoint, wrapAngle } from './config.js';
import { drawChart } from './render-world.js';

const CREAM = '#fff6e2';
const CHIP_BG = 'rgba(30,24,18,0.72)';

export function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function chip(ctx, x, y, w, h, fill) {
  ctx.fillStyle = 'rgba(20,14,8,0.35)';
  roundRectPath(ctx, x + 2, y + 3, w, h, 12); ctx.fill();
  ctx.fillStyle = fill || CHIP_BG;
  roundRectPath(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,232,190,0.35)'; ctx.lineWidth = 1.4;
  roundRectPath(ctx, x, y, w, h, 12); ctx.stroke();
}

function readout(ctx, x, y, w, label, value, unit, accent) {
  chip(ctx, x, y, w, 54);
  ctx.fillStyle = accent || PALETTE.gold;
  roundRectPath(ctx, x, y + 8, 5, 38, 2.5); ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.fillText(label, x + 16, y + 20);
  ctx.font = '800 27px system-ui, sans-serif'; ctx.fillStyle = CREAM;
  ctx.fillText(value, x + 16, y + 47);
  if (unit) {
    const vw = ctx.measureText(value).width;
    ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,233,184,0.9)';
    ctx.fillText(unit, x + 22 + vw, y + 47);
  }
}

function bar(ctx, x, y, w, label, frac, color, warn) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 12px system-ui, sans-serif'; ctx.fillStyle = CREAM;
  ctx.fillText(label, x, y + 8);
  const bx = x + 58, bw = w - 58;
  ctx.fillStyle = 'rgba(20,14,8,0.65)';
  roundRectPath(ctx, bx, y, bw, 16, 8); ctx.fill();
  const fw = Math.max(0, clamp(frac, 0, 1) * (bw - 4));
  if (fw > 2) {
    ctx.fillStyle = warn ? '#ff5a4e' : color;
    roundRectPath(ctx, bx + 2, y + 2, fw, 12, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRectPath(ctx, bx + 2, y + 2, fw, 5, 2.5); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,232,190,0.4)'; ctx.lineWidth = 1.2;
  roundRectPath(ctx, bx, y, bw, 16, 8); ctx.stroke();
}

function headingTape(ctx, cx, y, heading) {
  const w = 280, h = 34, x = cx - w / 2;
  chip(ctx, x, y, w, h, 'rgba(30,24,18,0.62)');
  ctx.save();
  roundRectPath(ctx, x + 4, y + 3, w - 8, h - 6, 9); ctx.clip();
  const deg = headingDeg(heading);
  const pxPerDeg = 3.4;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let d = -60; d <= 60; d += 5) {
    const hd = Math.round((deg + d) / 5) * 5;
    const off = wrapAngle((hd - deg) * Math.PI / 180) * 180 / Math.PI;
    const tx = cx + off * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const norm = ((hd % 360) + 360) % 360;
    const cardinal = norm % 90 === 0, major = norm % 30 === 0;
    ctx.strokeStyle = cardinal ? PALETTE.gold : 'rgba(255,240,210,0.75)';
    ctx.lineWidth = cardinal ? 2.6 : 1.6;
    ctx.beginPath(); ctx.moveTo(tx, y + h - 5); ctx.lineTo(tx, y + h - (major ? 14 : 9)); ctx.stroke();
    if (major) {
      ctx.font = cardinal ? '800 16px Georgia, serif' : '700 13px system-ui, sans-serif';
      ctx.fillStyle = cardinal ? PALETTE.gold : CREAM;
      const label = cardinal ? 'NESW'[norm / 90] : String(norm / 10).padStart(2, '0');
      ctx.fillText(label, tx, y + 12);
    }
  }
  ctx.restore();
  // center caret
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath();
  ctx.moveTo(cx - 7, y - 1); ctx.lineTo(cx + 7, y - 1); ctx.lineTo(cx, y + 9);
  ctx.closePath(); ctx.fill();
}

export function drawHUD(ctx, W, H, state, t) {
  const p = state.plane;
  const cockpit = state.view === 'cockpit';

  // ---- top-left: three big stacked readouts (inset clear of cockpit pillar)
  const lx = cockpit ? 122 : 18;
  readout(ctx, lx, 18, 196, 'ALTITUDE', fmtInt(Math.round(p.alt)), 'ft');
  readout(ctx, lx, 80, 196, 'AIRSPEED', String(Math.round(p.speed)), 'kt',
    p.stalled ? '#ff5a4e' : PALETTE.gold);
  readout(ctx, lx, 142, 196, 'HEADING',
    `${String(Math.round(headingDeg(p.heading))).padStart(3, '0')}°`, compassPoint(p.heading));

  // ---- top-center: objective banner (paper chip) + heading tape
  const banner = state.banner || (state.objective && state.objective.label) || '';
  if (banner) {
    ctx.font = '800 19px Georgia, serif';
    const bw = clamp(ctx.measureText(banner).width + 56, 260, 560);
    const bx = W / 2 - bw / 2;
    ctx.fillStyle = 'rgba(20,14,8,0.35)';
    roundRectPath(ctx, bx + 2, 21, bw, 46, 10); ctx.fill();
    ctx.fillStyle = PALETTE.paper;
    roundRectPath(ctx, bx, 18, bw, 46, 10); ctx.fill();
    ctx.strokeStyle = '#b89a6a'; ctx.lineWidth = 1.6;
    roundRectPath(ctx, bx, 18, bw, 46, 10); ctx.stroke();
    // postmark stamp dot on the banner
    ctx.strokeStyle = 'rgba(178,52,44,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx + 26, 41, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + 20, 41); ctx.lineTo(bx + 24.5, 45.5); ctx.lineTo(bx + 33, 35); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(banner, W / 2 + 14, 42);
  }
  headingTape(ctx, W / 2, 74, p.heading);

  // ---- top-right: score / combo / rings / postmarks
  const sx = W - 228 - (cockpit ? 40 : 0); // right stack inward, clear of cockpit pillar
  chip(ctx, sx, 18, 210, 86);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.fillText('SCORE', sx + 16, 38);
  ctx.font = '800 32px system-ui, sans-serif'; ctx.fillStyle = CREAM;
  ctx.fillText(fmtInt(Math.round(state.score || 0)), sx + 16, 72);
  const combo = state.combo || 1;
  ctx.textAlign = 'right';
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.fillText('COMBO', sx + 194, 38);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = combo > 1.05 ? PALETTE.gold : CREAM;
  ctx.fillText(`×${combo.toFixed(1)}`, sx + 194, 70);
  const ringsTotal = (state.rings || []).length;
  ctx.textAlign = 'left';
  ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,240,210,0.95)';
  ctx.fillText(ringsTotal ? `RINGS ${state.ringsHit || 0}/${ringsTotal}` : 'FREE FLIGHT', sx + 16, 96);
  if (state.bestCombo > 1.05) {
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,233,184,0.75)';
    ctx.fillText(`BEST ×${state.bestCombo.toFixed(1)}`, sx + 194, 96);
  }
  // postmarks chip under the score
  chip(ctx, sx, 112, 210, 38);
  // little envelope glyph
  const ex = sx + 16, ey = 124;
  ctx.fillStyle = CREAM; ctx.fillRect(ex, ey, 26, 17);
  ctx.strokeStyle = PALETTE.red; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + 13, ey + 10); ctx.lineTo(ex + 26, ey); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 16px system-ui, sans-serif'; ctx.fillStyle = CREAM;
  ctx.fillText(`POSTMARKS ${(state.postmarks || []).length}/20`, ex + 36, 132);

  // ---- toast: paper stamp card, upper third, clear of the ring lane
  if (state.toast && state.toast.text) {
    ctx.save();
    ctx.translate(W / 2, 148); ctx.rotate(-0.018); // below heading tape, ring lane (~y330) stays clear
    ctx.font = '800 26px Georgia, serif';
    const tw = 360;
    const th = state.toast.sub ? 84 : 64;
    ctx.fillStyle = 'rgba(20,14,8,0.4)';
    roundRectPath(ctx, -tw / 2 + 3, -th / 2 + 5, tw, th, 10); ctx.fill();
    ctx.fillStyle = PALETTE.paper;
    roundRectPath(ctx, -tw / 2, -th / 2, tw, th, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.red; ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    roundRectPath(ctx, -tw / 2 + 7, -th / 2 + 7, tw - 14, th - 14, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(state.toast.text, 0, state.toast.sub ? -15 : 1, tw - 36);
    if (state.toast.sub) {
      ctx.font = '600 15px Georgia, serif'; ctx.fillStyle = '#7a5c34';
      ctx.fillText(state.toast.sub, 0, 18, tw - 36);
    }
    ctx.restore();
  }

  // ---- warnings: stall + flare, center-lower, never over the next ring
  if (p.stalled && Math.sin(t * 9) > -0.55) {
    const label = 'STALL — NOSE DOWN';
    ctx.font = '800 30px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 52;
    chip(ctx, W / 2 - w / 2, H * 0.565, w, 52, 'rgba(150,28,22,0.88)');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff1e8';
    ctx.fillText(label, W / 2, H * 0.565 + 27);
  }
  if (state.flare && state.flare.prompt) {
    const pulse = 1 + 0.06 * Math.sin(t * 10);
    ctx.save(); ctx.translate(W / 2, H * 0.655); ctx.scale(pulse, pulse);
    ctx.font = '800 44px system-ui, sans-serif';
    const w = ctx.measureText('FLARE!').width + 64;
    chip(ctx, -w / 2, -34, w, 68, 'rgba(196,120,16,0.92)');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff8e8';
    ctx.fillText('FLARE!', 0, 2);
    ctx.restore();
  }

  // ---- thermal indicator chip, bottom-center
  if (state.thermal && state.thermal.inside) {
    const fpm = Math.round(state.thermal.strength || 0);
    const label = `THERMAL +${fmtInt(fpm)} fpm`;
    ctx.font = '800 17px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 58;
    const y = cockpit ? H * 0.70 - 52 : H - 58;
    chip(ctx, W / 2 - w / 2, y, w, 40, 'rgba(146,96,14,0.85)');
    // rising spiral glyph
    ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const f = i / 24, a = f * Math.PI * 4.4 - t * 3;
      const px = W / 2 - w / 2 + 24 + Math.cos(a) * 7;
      const py = y + 32 - f * 24;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff3cf';
    ctx.fillText(label, W / 2 - w / 2 + 42, y + 21);
  }

  // ---- bottom-left bars (chase only; cockpit has the panel)
  if (!cockpit) {
    chip(ctx, 18, H - 118, 252, 100);
    bar(ctx, 34, H - 104, 220, 'THR', clamp(p.throttle || 0, 0, 1), PALETTE.gold, false);
    bar(ctx, 34, H - 72, 220, 'FUEL', clamp(p.fuel, 0, 1), '#7fc97f', p.fuel < 0.18);
    bar(ctx, 34, H - 40, 220, 'HULL', clamp(p.hull, 0, 1), '#6ab6d9', p.hull < 0.3);
  }

  // ---- bottom-right chart (lifted above the panel in cockpit view)
  const mw = 190, mh = 140;
  const mx = W - mw - 18 - (cockpit ? 40 : 0);
  const my = cockpit ? H * 0.70 - mh - 16 : H - mh - 18;
  ctx.fillStyle = 'rgba(20,14,8,0.4)';
  roundRectPath(ctx, mx - 3, my - 3 + 3, mw + 6, mh + 6, 14); ctx.fill();
  drawChart(ctx, mx, my, mw, mh, state, { labels: false });
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '800 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,246,226,0.92)';
  ctx.fillText('TIDELINE CHART', mx + 4, my - 8);

  // ---- wind chip, bottom-center-left above the bars (chase) / panel (cockpit)
  if (state.wind) {
    const wdir = Math.round(headingDeg(state.wind.dir));
    const label = `WIND ${String(wdir).padStart(3, '0')}° ${Math.round(state.wind.speed)} kt`;
    ctx.font = '700 14px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 34;
    const x = cockpit ? 122 : 18;
    const y = cockpit ? H * 0.70 - 50 : H - 162;
    chip(ctx, x, y, w, 34, 'rgba(30,24,18,0.6)');
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = CREAM;
    ctx.fillText(label, x + 17, y + 18);
  }
}
