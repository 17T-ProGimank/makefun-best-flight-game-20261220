// Tideline Post — mission board, debrief, and help screens.
// Golden-hour paper / post-office aesthetic on Canvas 2D. Logical 1280x800.

import { SORTIES, ISLANDS, PALETTE, fmtInt } from './config.js';
import { drawChart } from './render-world.js';

const INK = (PALETTE && PALETTE.ink) || '#33241c';
const PAPER = (PALETTE && PALETTE.paper) || '#f6e3ba';
const CREAM = (PALETTE && PALETTE.cream) || '#fff3d6';
const GOLD = (PALETTE && PALETTE.gold) || '#e8a33d';
const RED = (PALETTE && PALETTE.red) || '#b6402f';
const TEAL = '#2e6f73';
const FAINT = 'rgba(51,36,28,0.55)';

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function font(ctx, size, weight, family) {
  ctx.font = `${weight || 400} ${size}px ${family || 'Georgia, "Times New Roman", serif'}`;
}

function text(ctx, str, x, y, size, color, align, weight) {
  font(ctx, size, weight);
  ctx.fillStyle = color || INK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(str), x, y);
}

function truncate(ctx, str, maxW) {
  let s = String(str);
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

function wrapLines(ctx, str, maxW, maxLines) {
  const words = String(str || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = trial;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    lines[maxLines - 1] = truncate(ctx, lines[maxLines - 1], maxW);
  }
  return lines;
}

function fmtTime(sec) {
  if (sec == null || !isFinite(sec) || sec <= 0) return '—';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function paperBackground(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f9e7bd');
  g.addColorStop(0.55, PAPER);
  g.addColorStop(1, '#eec98f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Low sun, upper right, behind everything.
  const sun = ctx.createRadialGradient(W - 150, 96, 8, W - 150, 96, 240);
  sun.addColorStop(0, 'rgba(255,190,84,0.85)');
  sun.addColorStop(0.35, 'rgba(244,150,62,0.38)');
  sun.addColorStop(1, 'rgba(244,150,62,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(W - 420, 0, 420, 360);
  ctx.beginPath();
  ctx.arc(W - 150, 96, 44, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(249,178,74,0.9)';
  ctx.fill();

  // Faint chart grid.
  ctx.strokeStyle = 'rgba(120,84,44,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < W; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 40; y < H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  // Double-rule post-office border.
  ctx.strokeStyle = 'rgba(51,36,28,0.75)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = 'rgba(182,64,47,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(21, 21, W - 42, H - 42);
}

function panel(ctx, x, y, w, h, fill) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || 'rgba(255,243,214,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(51,36,28,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function perforatedCircle(ctx, cx, cy, r, fill, stroke) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Perforation dots around the stamp edge.
  ctx.fillStyle = PAPER;
  const dots = Math.max(12, Math.round(r * 1.15));
  for (let i = 0; i < dots; i++) {
    const a = (i / dots) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function medalDisc(ctx, cx, cy, r, medal) {
  const colors = { S: '#f2b63c', A: '#e8dcc0', B: '#d99a5b', C: '#b9c4c2' };
  perforatedCircle(ctx, cx, cy, r, colors[medal] || '#e6d7b4', 'rgba(51,36,28,0.7)');
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(51,36,28,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, medal || '—', cx, cy + r * 0.38, Math.round(r * 1.05), INK, 'center', 700);
}

export function drawTitle(ctx, W, H, t, ui) {
  ctx.save();
  rr(ctx, W / 2 - 330, 30, 660, 92, 14);
  ctx.fillStyle = 'rgba(255,243,214,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(51,36,28,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'TIDELINE POST', W / 2, 76, 42, INK, 'center', 700);
  text(ctx, 'Golden-Hour Island Mail', W / 2, 106, 19, RED, 'center', 400);
  ctx.restore();
}

export function drawMissions(ctx, W, H, ui) {
  const selected = Math.max(0, Math.min(SORTIES.length - 1, ui.selected || 0));
  const postmarks = ui.postmarks || [];
  const medals = ui.medals || {};
  const bestScores = ui.bestScores || {};

  paperBackground(ctx, W, H);

  // Header.
  text(ctx, 'TIDELINE POST', 40, 66, 44, INK, 'left', 700);
  text(ctx, 'Golden-Hour Island Mail', 42, 96, 20, RED, 'left', 400);
  text(
    ctx,
    `20 islands · 84 rings · 7 sorties + free flight · Postmarks ${postmarks.length}/20`,
    W - 44, 96, 16, INK, 'right', 600
  );
  ctx.strokeStyle = 'rgba(51,36,28,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, 112);
  ctx.lineTo(W - 40, 112);
  ctx.stroke();

  // Left: archipelago chart.
  const chartX = 40, chartY = 128, chartW = 592, chartH = 548;
  panel(ctx, chartX, chartY, chartW, chartH);
  text(ctx, 'ARCHIPELAGO CHART', chartX + 22, chartY + 32, 17, INK, 'left', 700);
  text(ctx, 'land at an island to collect its postmark', chartX + chartW - 22, chartY + 32, 14, FAINT, 'right');
  const chartState = {
    plane: { x: 1800, y: 6800, heading: 0.8 },
    rings: [],
    nextRing: 0,
    postmarks,
    seed: ui.seed == null ? 1 : ui.seed,
    sortie: SORTIES[0],
  };
  drawChart(ctx, chartX + 18, chartY + 46, chartW - 36, chartH - 92, chartState, { labels: true });
  text(ctx, 'Port Tideline · CSV Tideline carrier SE · thermals marked ~', chartX + 22, chartY + chartH - 16, 14, FAINT);

  // Right: sortie rows.
  const listX = 656, listY = 128, listW = W - listX - 40;
  let y = listY;
  SORTIES.forEach((sortie, i) => {
    const isSel = i === selected;
    const h = isSel ? 112 : 54;
    rr(ctx, listX, y, listW, h, 10);
    ctx.fillStyle = isSel ? 'rgba(255,214,130,0.95)' : 'rgba(255,243,214,0.78)';
    ctx.fill();
    ctx.strokeStyle = isSel ? GOLD : 'rgba(51,36,28,0.4)';
    ctx.lineWidth = isSel ? 3 : 1.2;
    ctx.stroke();
    if (isSel) {
      // Stamp-style dashed inner border.
      ctx.save();
      ctx.setLineDash([5, 4]);
      rr(ctx, listX + 6, y + 6, listW - 12, h - 12, 7);
      ctx.strokeStyle = 'rgba(182,64,47,0.75)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Sortie number in a stamp circle.
    perforatedCircle(ctx, listX + 36, y + 30, 21, isSel ? '#fff0c4' : CREAM, 'rgba(51,36,28,0.6)');
    text(ctx, String(sortie.num != null ? sortie.num : i + 1), listX + 36, y + 38, 20, INK, 'center', 700);

    font(ctx, 21, 700);
    const title = truncate(ctx, sortie.title || sortie.id, listW - 190);
    text(ctx, title, listX + 70, y + 27, 21, INK, 'left', 700);

    const best = bestScores[sortie.id];
    const meta = [
      String(sortie.kind || '').toUpperCase(),
      `Par ${fmtTime(sortie.par)}`,
      `${sortie.ringCount || 0} rings`,
      best ? `Best ${fmtInt(best)}` : null,
    ].filter(Boolean).join('  ·  ');
    text(ctx, meta, listX + 70, y + 50, 14, isSel ? '#6b4423' : FAINT, 'left', isSel ? 600 : 400);

    // Medal badge, or an empty stamp slot.
    const medal = medals[sortie.id];
    if (medal) {
      medalDisc(ctx, listX + listW - 40, y + 30, 21, medal);
    } else {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(listX + listW - 40, y + 30, 19, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(51,36,28,0.35)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
      text(ctx, '·', listX + listW - 40, y + 36, 18, FAINT, 'center');
    }

    if (isSel) {
      font(ctx, 15, 400);
      const lines = wrapLines(ctx, sortie.brief || '', listW - 110, 2);
      lines.forEach((line, li) => {
        text(ctx, line, listX + 70, y + 73 + li * 19, 15, '#4a3220');
      });
    }
    y += h + 7;
  });

  // Footer controls.
  text(
    ctx,
    '↑↓ choose sortie · Enter fly · W/S climb & descend · A/D bank · Shift/Ctrl throttle · Space drop · G gear · C camera · H help',
    W / 2, H - 58, 15, INK, 'center', 600
  );
  text(
    ctx,
    'Thread the rings, ride the thermals, flare over the strip — the mail must get through before dark.',
    W / 2, H - 32, 14, FAINT, 'center'
  );
}

function resultOf(state) {
  if (state && state.result) return state.result;
  const sortie = (state && state.sortie) || {};
  return {
    sortieId: sortie.id,
    title: sortie.title || 'Sortie',
    score: (state && state.score) || 0,
    breakdown: (state && state.breakdown) || {},
    medal: 'C',
    par: sortie.par,
    time: (state && state.time) || 0,
    ringsHit: (state && state.ringsHit) || 0,
    bullseyes: (state && state.bullseyes) || 0,
    postmarks: (state && state.postmarks) || [],
    bestCombo: (state && state.bestCombo) || 0,
    flareGrade: state && state.flare ? state.flare.grade : null,
    recorder: (state && state.recorder) || [],
  };
}

function drawRecorder(ctx, x, y, w, h, recorder) {
  panel(ctx, x, y, w, h);
  text(ctx, 'FLIGHT RECORDER', x + 20, y + 30, 16, INK, 'left', 700);
  // Legend.
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x + w - 230, y + 24); ctx.lineTo(x + w - 196, y + 24); ctx.stroke();
  text(ctx, 'Altitude', x + w - 188, y + 29, 14, INK);
  ctx.strokeStyle = TEAL;
  ctx.beginPath(); ctx.moveTo(x + w - 104, y + 24); ctx.lineTo(x + w - 70, y + 24); ctx.stroke();
  text(ctx, 'Speed', x + w - 62, y + 29, 14, INK);

  const gx = x + 58, gy = y + 48, gw = w - 86, gh = h - 92;
  ctx.strokeStyle = 'rgba(51,36,28,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(51,36,28,0.14)';
  ctx.beginPath();
  for (let i = 1; i < 4; i++) {
    ctx.moveTo(gx, gy + (gh * i) / 4);
    ctx.lineTo(gx + gw, gy + (gh * i) / 4);
    ctx.moveTo(gx + (gw * i) / 4, gy);
    ctx.lineTo(gx + (gw * i) / 4, gy + gh);
  }
  ctx.stroke();

  const pts = (recorder || []).filter((p) => p && isFinite(p.t));
  if (pts.length < 2) {
    text(ctx, 'No recorder trace for this flight.', gx + gw / 2, gy + gh / 2, 15, FAINT, 'center');
    return;
  }
  const tMax = Math.max(...pts.map((p) => p.t), 1);
  const series = [
    { key: 'alt', color: RED },
    { key: 'speed', color: TEAL },
  ];
  for (const s of series) {
    const vals = pts.map((p) => p[s.key] || 0);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { hi += 0.5; lo -= 0.5; }
    const pad = (hi - lo) * 0.12;
    lo -= pad; hi += pad;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = gx + (p.t / tMax) * gw;
      const py = gy + gh - (((p[s.key] || 0) - lo) / (hi - lo)) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (s.key === 'alt') {
      text(ctx, fmtInt(Math.round(hi)), gx - 8, gy + 14, 13, RED, 'right');
      text(ctx, fmtInt(Math.round(lo)), gx - 8, gy + gh, 13, RED, 'right');
    }
  }
  text(ctx, '0:00', gx, gy + gh + 22, 13, FAINT);
  text(ctx, fmtTime(tMax), gx + gw, gy + gh + 22, 13, FAINT, 'right');
  text(ctx, 'time', gx + gw / 2, gy + gh + 22, 13, FAINT, 'center');
}

function drawAlbum(ctx, x, y, w, h, collectedIds) {
  panel(ctx, x, y, w, h);
  const collected = new Set(collectedIds || []);
  text(ctx, 'POSTMARK ALBUM', x + 20, y + 30, 16, INK, 'left', 700);
  text(ctx, `${collected.size}/20 collected`, x + w - 20, y + 30, 15, RED, 'right', 700);

  // One uniform 5x4 grid: every island gets the same cell, stamp circle
  // centred on the same row baseline, name directly under it.
  const cols = 5;
  const rows = 4;
  const gridX = x + 16;
  const gridY = y + 44;
  const cellW = (w - 32) / cols;
  const cellH = (h - 52) / rows;
  const stampR = 16;
  ISLANDS.slice(0, 20).forEach((island, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = Math.round(gridX + cellW * col + cellW / 2);
    const cy = Math.round(gridY + cellH * row + stampR + 2);
    const nameY = cy + stampR + 17;
    const has = collected.has(island.id);
    if (has) {
      perforatedCircle(ctx, cx, cy, stampR, '#ffe2a0', 'rgba(182,64,47,0.8)');
      text(ctx, '✉', cx, cy + 6, 16, RED, 'center', 700);
    } else {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, stampR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(51,36,28,0.32)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
    font(ctx, 13, has ? 600 : 400);
    text(
      ctx, truncate(ctx, island.name, cellW - 4), cx, nameY, 13,
      has ? INK : 'rgba(51,36,28,0.38)', 'center', has ? 600 : 400
    );
  });
}

export function drawDebrief(ctx, W, H, state) {
  const result = resultOf(state);
  const breakdown = result.breakdown || {};
  const postmarkIds = Array.isArray(result.postmarks)
    ? result.postmarks
    : (state && state.postmarks) || [];
  const ringsTotal = state && state.rings ? state.rings.length : 0;

  paperBackground(ctx, W, H);

  text(ctx, `DEBRIEF — ${result.title || 'Sortie'}`, 40, 64, 36, INK, 'left', 700);
  text(ctx, 'Tideline Post · flight log & postmark album', 42, 94, 17, RED);
  text(ctx, fmtInt(result.score || 0), W - 190, 66, 40, INK, 'right', 700);
  text(ctx, 'TOTAL SCORE', W - 190, 92, 14, FAINT, 'right', 600);
  medalDisc(ctx, W - 104, 66, 46, result.medal || 'C');
  ctx.strokeStyle = 'rgba(51,36,28,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, 112);
  ctx.lineTo(W - 40, 112);
  ctx.stroke();

  // Flight log (left) and score breakdown (right).
  const topY = 128, topH = 252;
  panel(ctx, 40, topY, 560, topH);
  text(ctx, 'FLIGHT LOG', 62, topY + 34, 17, INK, 'left', 700);
  const logRows = [
    ['Time', `${fmtTime(result.time)}  ·  par ${fmtTime(result.par)}`],
    ['Rings', ringsTotal ? `${result.ringsHit || 0} / ${ringsTotal}` : `${result.ringsHit || 0}`],
    ['Bullseyes', `${result.bullseyes || 0}`],
    ['Best combo', `x${Number(result.bestCombo || 0).toFixed(1)}`],
    ['Flare grade', result.flareGrade || '—'],
    ['Postmarks', `${postmarkIds.length} / 20`],
  ];
  logRows.forEach(([label, value], i) => {
    const ry = topY + 70 + i * 30;
    text(ctx, label, 62, ry, 16, FAINT);
    text(ctx, value, 578, ry, 17, INK, 'right', 700);
    if (i < logRows.length - 1) {
      ctx.strokeStyle = 'rgba(51,36,28,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(62, ry + 10);
      ctx.lineTo(578, ry + 10);
      ctx.stroke();
    }
  });

  const bx = 624, bw = W - bx - 40;
  panel(ctx, bx, topY, bw, topH);
  text(ctx, 'SCORE BREAKDOWN', bx + 22, topY + 34, 17, INK, 'left', 700);
  const scoreRows = [
    ['Rings', breakdown.rings || 0],
    ['Postmarks', breakdown.postmarks || 0],
    ['Objective', breakdown.objective || 0],
    ['Landing', breakdown.landing || 0],
    ['Time bonus', breakdown.timeBonus || 0],
  ];
  scoreRows.forEach(([label, value], i) => {
    const ry = topY + 70 + i * 30;
    text(ctx, label, bx + 22, ry, 16, FAINT);
    text(ctx, fmtInt(value), bx + bw - 22, ry, 17, INK, 'right', 600);
  });
  const totalY = topY + 70 + scoreRows.length * 30 + 6;
  ctx.strokeStyle = 'rgba(182,64,47,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx + 22, totalY - 24);
  ctx.lineTo(bx + bw - 22, totalY - 24);
  ctx.stroke();
  text(ctx, 'TOTAL', bx + 22, totalY + 4, 18, INK, 'left', 700);
  text(ctx, fmtInt(result.score || 0), bx + bw - 22, totalY + 4, 22, RED, 'right', 700);

  // Recorder graph and postmark album.
  const botY = topY + topH + 18, botH = 272;
  drawRecorder(ctx, 40, botY, 640, botH, result.recorder);
  drawAlbum(ctx, 700, botY, W - 700 - 40, botH, postmarkIds);

  text(ctx, 'Enter — mission board · R — fly again', W / 2, H - 34, 16, INK, 'center', 600);
}

export function drawHelp(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(28,16,20,0.55)';
  ctx.fillRect(0, 0, W, H);

  const x = W / 2 - 410, y = H / 2 - 268, w = 820, h = 536;
  panel(ctx, x, y, w, h, 'rgba(255,243,214,0.97)');
  ctx.save();
  ctx.setLineDash([6, 5]);
  rr(ctx, x + 9, y + 9, w - 18, h - 18, 9);
  ctx.strokeStyle = 'rgba(182,64,47,0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  text(ctx, 'PILOT’S HANDBOOK', W / 2, y + 52, 30, INK, 'center', 700);
  text(ctx, 'Tideline Post · Golden-Hour Island Mail', W / 2, y + 80, 16, RED, 'center');

  const colX = [x + 44, x + w / 2 + 24];
  const colW = w / 2 - 68;
  text(ctx, 'CONTROLS', colX[0], y + 122, 17, INK, 'left', 700);
  const controls = [
    ['W / ↑', 'climb'],
    ['S / ↓', 'descend'],
    ['A D / ← →', 'bank & turn'],
    ['Shift / Ctrl', 'throttle up / down'],
    ['+ / −, wheel', 'throttle trim'],
    ['Drag mouse', 'steer toward pointer'],
    ['Space', 'drop mail / cargo / water'],
    ['G', 'landing gear'],
    ['C', 'chase / cockpit camera'],
    ['P / Esc', 'pause'],
    ['M', 'mute'],
    ['R', 'restart sortie'],
  ];
  controls.forEach(([key, what], i) => {
    const ry = y + 152 + i * 29;
    text(ctx, key, colX[0], ry, 15, RED, 'left', 700);
    text(ctx, what, colX[0] + 138, ry, 15, INK);
  });

  text(ctx, 'HOW THE MAIL WORKS', colX[1], y + 122, 17, INK, 'left', 700);
  const notes = [
    ['Rings', 'Thread each golden ring in order. Dead centre is a bullseye; combos multiply score.'],
    ['Postmarks', 'Land at an island airfield or the carrier to stamp its postmark. 20 to collect.'],
    ['Thermals', 'Shimmering columns of rising air. Circle inside to climb free and save fuel.'],
    ['The flare', 'On final, when prompted, ease the nose up and settle — a greaser pays best.'],
    ['Stall', 'Too slow and the wing drops. Nose down, add throttle, recover early.'],
  ];
  let ny = y + 152;
  for (const [head, body] of notes) {
    text(ctx, head, colX[1], ny, 15, RED, 'left', 700);
    font(ctx, 14, 400);
    const lines = wrapLines(ctx, body, colW, 2);
    lines.forEach((line, li) => text(ctx, line, colX[1], ny + 20 + li * 19, 14, INK));
    ny += 72;
  }

  text(ctx, 'H or Esc — back to the sky', W / 2, y + h - 30, 15, FAINT, 'center', 600);
  ctx.restore();
}
