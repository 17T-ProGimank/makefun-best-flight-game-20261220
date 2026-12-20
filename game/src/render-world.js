// TIDELINE POST — world renderer. Canvas 2D, painterly golden-hour archipelago.
// Pseudo-3D projection: camera behind/above the plane, forward along heading.
import {
  WORLD, ISLANDS, AIRFIELDS, CARRIER, THERMALS, PALETTE,
  clamp, lerp, wrapAngle, mulberry32, fmtInt, headingDeg,
} from './config.js';

const FOCAL = 900;
const ALT_K = 0.28; // feet -> world-unit vertical squash, tuned for legibility

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function poly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
// Irregular closed blob: radius wobbles with angle via seeded harmonics, so
// coastlines read as land, not pancakes. Same seed => same shape at any scale,
// which lets foam/sand/grass layers nest by simply scaling rx/ry.
function blobPath(ctx, cx, cy, rx, ry, seed) {
  const rng = mulberry32(seed);
  const p1 = rng() * 6.28, p2 = rng() * 6.28, p3 = rng() * 6.28;
  const N = 44;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const f = 1 + 0.15 * Math.sin(3 * a + p1) + 0.10 * Math.sin(5 * a + p2)
      + 0.055 * Math.sin(8 * a + p3);
    const px = cx + Math.cos(a) * rx * f;
    const py = cy + Math.sin(a) * ry * f;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function blob(ctx, cx, cy, rx, ry, seed, fill) {
  blobPath(ctx, cx, cy, Math.max(rx, 0.1), Math.max(ry, 0.1), seed);
  ctx.fillStyle = fill; ctx.fill();
}
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------------------------------------------------------------- projection
export function project(state, W, H, x, y, alt) {
  const p = state.plane;
  const fx = Math.sin(p.heading), fy = -Math.cos(p.heading); // forward
  const rxv = Math.cos(p.heading), ryv = Math.sin(p.heading); // right
  const back = state.view === 'cockpit' ? 0 : 520;
  const camX = p.x - fx * back, camY = p.y - fy * back;
  const camAlt = p.alt + (state.view === 'cockpit' ? 40 : 260);
  const dx = x - camX, dy = y - camY;
  const depth = dx * fx + dy * fy;
  const lateral = dx * rxv + dy * ryv;
  const horizon = H * 0.40 + clamp(p.pitch || 0, -0.5, 0.5) * 110;
  const scale = FOCAL / Math.max(depth, 1);
  return {
    sx: W / 2 + lateral * scale,
    sy: horizon + (camAlt - (alt || 0)) * scale * ALT_K,
    scale, depth, behind: depth <= 1, horizon,
  };
}
const onScreen = (pr, W, H, m) => !pr.behind && pr.sx > -m && pr.sx < W + m && pr.sy > -m && pr.sy < H + m;

// ------------------------------------------------------------------- sky/sea
function drawSky(ctx, W, H, state, t, mode) {
  const horizon = H * 0.40 + clamp(state.plane.pitch || 0, -0.5, 0.5) * 110;
  const g = ctx.createLinearGradient(0, 0, 0, horizon * 1.15);
  if (mode === 'night') { g.addColorStop(0, '#101736'); g.addColorStop(0.6, '#27305e'); g.addColorStop(1, '#5a4a72'); }
  else if (mode === 'storm') { g.addColorStop(0, '#5d6b78'); g.addColorStop(0.65, '#8b98a0'); g.addColorStop(1, '#c2b49b'); }
  else { // warm golden hour: blue-violet only at the very top, peach/gold horizon
    g.addColorStop(0, '#6e7cae'); g.addColorStop(0.20, '#b98d9d');
    g.addColorStop(0.48, '#eda57e'); g.addColorStop(0.78, '#f9c57e'); g.addColorStop(1, '#ffe3a1');
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 2);

  // sun (west) / moon (east): placed by relative bearing so turning feels real
  const bearing = mode === 'night' ? Math.PI / 2 : Math.PI * 1.5;
  const rel = wrapAngle(bearing - state.plane.heading);
  const sunX = W / 2 + Math.tan(clamp(rel, -1.25, 1.25)) * FOCAL;
  const sunY = horizon - (mode === 'night' ? H * 0.20 : H * 0.14);
  const sunVisible = Math.abs(rel) < 1.35;
  if (mode === 'night') {
    const rng = mulberry32(4242);
    ctx.fillStyle = '#f4ecd8';
    for (let i = 0; i < 170; i++) {
      const sx = rng() * W, sy = rng() * horizon * 0.92, r = rng() * 1.6 + 0.4;
      ctx.globalAlpha = 0.35 + rng() * 0.65; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (sunVisible) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
      glow.addColorStop(0, 'rgba(240,238,220,0.55)'); glow.addColorStop(1, 'rgba(240,238,220,0)');
      ctx.fillStyle = glow; ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
      ellipse(ctx, sunX, sunY, 30, 30, '#f2ecd9');
      ellipse(ctx, sunX - 9, sunY - 6, 6, 5, 'rgba(190,185,165,0.7)');
      ellipse(ctx, sunX + 11, sunY + 9, 4.5, 4, 'rgba(190,185,165,0.6)');
    }
  } else if (sunVisible) {
    const glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 430);
    glow.addColorStop(0, mode === 'storm' ? 'rgba(255,230,190,0.40)' : 'rgba(255,205,120,0.95)');
    glow.addColorStop(0.35, 'rgba(255,175,95,0.42)'); glow.addColorStop(1, 'rgba(255,175,95,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 430, sunY - 430, 860, 860);
    ellipse(ctx, sunX, sunY, 54, 54, PALETTE.sun);
    ellipse(ctx, sunX, sunY, 42, 42, '#fff6d8');
  }

  // layered haze mountains, parallaxed by heading, wrapping pattern
  const layers = mode === 'night'
    ? [['rgba(38,44,84,0.85)', 58, 11], ['rgba(24,30,62,0.95)', 92, 23]]
    : mode === 'storm'
      ? [['rgba(110,124,132,0.55)', 52, 11], ['rgba(84,100,110,0.75)', 86, 23]]
      : [['rgba(178,128,120,0.38)', 52, 11], ['rgba(132,98,104,0.52)', 88, 23]];
  layers.forEach(([color, amp, seed], li) => {
    const rng = mulberry32(seed * 977);
    const peaks = [];
    for (let i = 0; i <= 24; i++) peaks.push(0.25 + rng() * 0.75);
    const patW = 1920, off = ((-headingDeg(state.plane.heading) * (3.2 + li * 2.4)) % patW + patW) % patW;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-patW, horizon + 2);
    for (let rep = -1; rep <= 1; rep++) {
      for (let i = 0; i <= 24; i++) {
        const px = rep * patW + (i / 24) * patW - off + patW;
        ctx.lineTo(px, horizon - peaks[i] * amp);
        if (i < 24) ctx.lineTo(px + patW / 48, horizon - Math.min(peaks[i], peaks[i + 1]) * amp * 0.45);
      }
    }
    ctx.lineTo(W + patW, horizon + 2); ctx.closePath(); ctx.fill();
  });
  return { horizon, sunX, sunVisible };
}

function drawSea(ctx, W, H, state, t, mode, horizon, sunX, sunVisible) {
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  if (mode === 'night') { g.addColorStop(0, '#1d2c52'); g.addColorStop(1, '#0d1836'); }
  else if (mode === 'storm') { g.addColorStop(0, '#4d6470'); g.addColorStop(1, '#2c424e'); }
  else { g.addColorStop(0, PALETTE.seaLight); g.addColorStop(0.25, '#2e7d8c'); g.addColorStop(1, PALETTE.seaDeep); }
  ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
  // warm band where sky meets sea
  ctx.fillStyle = mode === 'night' ? 'rgba(150,140,190,0.25)' : 'rgba(255,190,120,0.35)';
  ctx.fillRect(0, horizon - 1, W, 3);

  // sun glitter path
  if (sunVisible && mode !== 'storm') {
    const rng = mulberry32(777);
    for (let i = 0; i < 130; i++) {
      const f = Math.pow(rng(), 1.6);
      const y = horizon + 6 + f * (H - horizon - 16);
      const spread = 26 + f * 240;
      const x = sunX + (rng() * 2 - 1) * spread;
      const len = 8 + f * 46 * (0.5 + rng());
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.7 + i * 2.39));
      ctx.strokeStyle = mode === 'night'
        ? `rgba(230,232,210,${0.30 * tw})` : `rgba(255,205,130,${0.55 * tw})`;
      ctx.lineWidth = 1.4 + f * 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
    }
  }
  // wave strokes, perspective rows, drifting with heading so the sea moves
  const rng = mulberry32(31337);
  const off = (headingDeg(state.plane.heading) * 6) % W;
  ctx.lineCap = 'round';
  for (let i = 0; i < 110; i++) {
    const f = Math.pow(rng(), 1.35);
    const y = horizon + 10 + f * (H - horizon - 24);
    let x = (rng() * W - off) % W; if (x < 0) x += W;
    const len = 14 + f * 70;
    ctx.strokeStyle = mode === 'night' ? 'rgba(160,180,230,0.16)' : 'rgba(220,245,240,0.20)';
    ctx.lineWidth = 1.2 + f * 2.2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 2 - f * 4, x + len, y); ctx.stroke();
  }
}

// -------------------------------------------------------------------- clouds
function cloudPuff(ctx, x, y, s, color, alpha) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  const blobs = [[0, 0, 1], [-0.85, 0.16, 0.68], [0.85, 0.14, 0.72], [-0.4, -0.3, 0.62], [0.45, -0.34, 0.66], [0, 0.28, 0.9]];
  for (const [bx, by, br] of blobs) ellipse(ctx, x + bx * s, y + by * s * 0.55, s * br, s * br * 0.52, color);
  ctx.globalAlpha = 1;
}
function drawClouds(ctx, W, H, state, t, mode, shadowsOnly) {
  const rng = mulberry32((state.seed || 1) * 131 + 17);
  for (let i = 0; i < 16; i++) { // fewer, smaller clouds — never a sky-filling blob
    const cx = rng() * WORLD.w, cy = rng() * WORLD.h;
    const alt = 3200 + rng() * 1200, size = 110 + rng() * 150;
    const drift = (t * 6) % WORLD.w;
    const pr = project(state, W, H, (cx + drift) % WORLD.w, cy, shadowsOnly ? 0 : alt);
    if (!onScreen(pr, W, H, 340) || pr.depth > 9000) continue;
    // puff spans ~3.14*s wide, so s<=62 keeps every cloud <= ~195px across
    const s = clamp(size * pr.scale, 5, 62);
    if (shadowsOnly) { ellipse(ctx, pr.sx + s * 0.35, pr.sy, s * 1.15, s * 0.30, 'rgba(10,40,60,0.10)'); continue; }
    if (pr.sy > H * 0.26) continue;                    // centers stay high in the sky
    if (Math.abs(pr.sx - W / 2) < 320) continue;       // clear corridor around screen center / next ring
    if (mode === 'night') { cloudPuff(ctx, pr.sx, pr.sy, s, '#2c3560', 0.62); cloudPuff(ctx, pr.sx, pr.sy - s * 0.14, s * 0.8, '#3d4878', 0.5); }
    else if (mode === 'storm') { cloudPuff(ctx, pr.sx, pr.sy, s, '#6d7a84', 0.7); cloudPuff(ctx, pr.sx, pr.sy - s * 0.15, s * 0.82, '#8b979f', 0.62); }
    else {
      cloudPuff(ctx, pr.sx, pr.sy + s * 0.16, s, '#e8907c', 0.32);          // sunset underside
      cloudPuff(ctx, pr.sx, pr.sy, s, '#fdf0dd', 0.58);
      cloudPuff(ctx, pr.sx - s * 0.18, pr.sy - s * 0.20, s * 0.72, '#fffaf0', 0.55);
    }
  }
  if (shadowsOnly) return;
  // Heading-parallax wisps high at the frame edges: guarantee a little sky
  // texture in every view without ever crossing the center corridor. Edge
  // anchors sway with heading so they drift as you turn, never center-frame.
  const wrng = mulberry32(90210);
  const anchors = [0.07, 0.20, 0.80, 0.93];
  for (let i = 0; i < anchors.length; i++) {
    const wy = 40 + wrng() * H * 0.13, ws = 34 + wrng() * 26;
    const wx = anchors[i] * W + Math.sin(state.plane.heading + i * 1.7) * 46 + Math.sin(t * 0.12 + i) * 8;
    if (mode === 'night') cloudPuff(ctx, wx, wy, ws, '#39436e', 0.5);
    else if (mode === 'storm') cloudPuff(ctx, wx, wy, ws, '#7d8a93', 0.55);
    else {
      cloudPuff(ctx, wx, wy + ws * 0.14, ws, '#e8907c', 0.30);
      cloudPuff(ctx, wx, wy, ws, '#fff3e0', 0.60);
      cloudPuff(ctx, wx - ws * 0.15, wy - ws * 0.18, ws * 0.7, '#fffaf0', 0.55);
    }
  }
}

// ------------------------------------------------------------------- islands
function drawIsland(ctx, W, H, state, t, mode, isl) {
  const pr = project(state, W, H, isl.x, isl.y, 0);
  if (!onScreen(pr, W, H, isl.r * pr.scale + 160) || pr.depth > 11000) return;
  const rx = Math.max(isl.r * pr.scale, 2), ry = rx * 0.21; // strong vertical squash = perspective
  const night = mode === 'night';
  const coastSeed = hashStr(isl.id) + 7;
  // foam + thin sand ring + grass, all following the same irregular coastline
  blob(ctx, pr.sx, pr.sy + ry * 0.08, rx * 1.05, ry * 1.12, coastSeed, night ? 'rgba(190,210,240,0.35)' : 'rgba(255,250,235,0.75)');
  blob(ctx, pr.sx, pr.sy, rx, ry, coastSeed, night ? '#8a7a5e' : PALETTE.sand);
  blob(ctx, pr.sx, pr.sy - ry * 0.14, rx * 0.925, ry * 0.90, coastSeed, night ? '#2c4a3e' : PALETTE.grassDark);
  blob(ctx, pr.sx - rx * 0.08, pr.sy - ry * 0.28, rx * 0.80, ry * 0.74, coastSeed, night ? '#35594a' : PALETTE.grass);
  // raised terrain dome: shaded mass offset east, lit slope west, so it reads 3D not disc
  if (rx > 26) {
    const domeH = ry * (1.5 + clamp(isl.h / 420, 0, 1.6));
    blob(ctx, pr.sx + rx * 0.10, pr.sy - domeH * 0.42, rx * 0.58, domeH * 0.62, coastSeed + 31, night ? '#27483a' : '#4d7d43');
    blob(ctx, pr.sx - rx * 0.14, pr.sy - domeH * 0.52, rx * 0.46, domeH * 0.58, coastSeed + 31, night ? '#33594a' : '#7fae56');
    blob(ctx, pr.sx - rx * 0.26, pr.sy - domeH * 0.66, rx * 0.28, domeH * 0.40, coastSeed + 31, night ? '#3d6652' : '#97c46a');
    // darker green patches breaking up the dome
    const prng = mulberry32(hashStr(isl.id) + 41);
    for (let i = 0; i < 7; i++) {
      const px = pr.sx + (prng() * 2 - 1) * rx * 0.52;
      const py = pr.sy - ry * 0.25 - prng() * domeH * 0.85;
      ellipse(ctx, px, py, rx * (0.10 + prng() * 0.13), ry * (0.30 + prng() * 0.35),
        night ? 'rgba(18,44,34,0.55)' : 'rgba(52,102,54,0.45)');
    }
  }

  // hills: lit west face, shaded east face; rock peak when tall
  const rng = mulberry32(hashStr(isl.id));
  const hillH = clamp(isl.h * pr.scale * ALT_K * 1.35, 0, ry * 4.2);
  const nHills = isl.h > 350 ? 3 : 2;
  for (let i = 0; i < nHills; i++) {
    const hx = pr.sx + (rng() * 2 - 1) * rx * 0.42;
    const hw = rx * (0.34 + rng() * 0.30);
    const hh = hillH * (0.55 + rng() * 0.6);
    const baseY = pr.sy - ry * 0.18;
    if (hh < 3) continue;
    poly(ctx, [[hx - hw, baseY], [hx, baseY - hh], [hx, baseY]], night ? '#2f5747' : '#7fae56');
    poly(ctx, [[hx, baseY - hh], [hx + hw, baseY], [hx, baseY]], night ? '#213f35' : '#4d7d43');
    if (isl.h > 350 && i === 0) {
      const pw = hw * 0.34;
      poly(ctx, [[hx - pw, baseY - hh * 0.62], [hx, baseY - hh], [hx, baseY - hh * 0.62]], night ? '#5a5f78' : PALETTE.rock);
      poly(ctx, [[hx, baseY - hh], [hx + pw, baseY - hh * 0.62], [hx, baseY - hh * 0.62]], night ? '#42465e' : '#6e6258');
      if (isl.h > 520) poly(ctx, [[hx - pw * 0.45, baseY - hh * 0.85], [hx, baseY - hh], [hx + pw * 0.45, baseY - hh * 0.85], [hx, baseY - hh * 0.76]], '#fff6e8');
    }
  }
  // tree speckle in clusters on the green + dome slopes
  if (rx > 48) {
    const treeCol = night ? 'rgba(16,44,32,0.85)' : 'rgba(38,88,46,0.65)';
    for (let i = 0; i < 20; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 0.72;
      const tx = pr.sx + Math.cos(a) * rx * d;
      const ty = pr.sy - ry * 0.35 + Math.sin(a) * ry * 0.6 * d - (1 - d) * ry * 1.15;
      for (let k = 0; k < 4; k++) {
        ellipse(ctx, tx + (rng() * 2 - 1) * rx * 0.035, ty + (rng() * 2 - 1) * ry * 0.22,
          clamp(rx * 0.024, 1.6, 8), clamp(rx * 0.018, 1.3, 6), treeCol);
      }
    }
  }

  // airfield runway
  const field = AIRFIELDS.find((f) => f.islandId === isl.id);
  if (field && rx > 26) {
    const fx = Math.sin(field.heading), fy = -Math.cos(field.heading);
    const gx = Math.cos(field.heading), gy = Math.sin(field.heading);
    const L = 380, Wd = 52, corners = [];
    for (const [a, b] of [[-L, -Wd], [L, -Wd], [L, Wd], [-L, Wd]]) {
      const c = project(state, W, H, field.x + fx * a + gx * b, field.y + fy * a + gy * b, 24);
      corners.push([c.sx, c.sy]);
    }
    poly(ctx, corners, night ? '#333a4a' : '#5a5148', 'rgba(255,244,214,0.8)', clamp(pr.scale * 3, 1, 3));
    ctx.strokeStyle = 'rgba(255,244,214,0.9)'; ctx.lineWidth = clamp(pr.scale * 4, 1, 4);
    ctx.setLineDash([clamp(26 * pr.scale, 4, 26), clamp(20 * pr.scale, 3, 20)]);
    const c1 = project(state, W, H, field.x - fx * L * 0.92, field.y - fy * L * 0.92, 24);
    const c2 = project(state, W, H, field.x + fx * L * 0.92, field.y + fy * L * 0.92, 24);
    ctx.beginPath(); ctx.moveTo(c1.sx, c1.sy); ctx.lineTo(c2.sx, c2.sy); ctx.stroke(); ctx.setLineDash([]);
  }

  // village: clustered houses, amber windows
  const houses = clamp(Math.round(3 + Math.log10(Math.max(isl.pop, 10)) * 6), 4, 30);
  const hs = clamp(34 * pr.scale, 1.6, 26);
  for (let i = 0; i < houses; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 0.5;
    const hx = pr.sx + Math.cos(a) * rx * d + rx * 0.12;
    const hy = pr.sy - ry * 0.05 + Math.sin(a) * ry * 0.55 * d;
    if (hs < 3) { ellipse(ctx, hx, hy, hs, hs * 0.7, night ? '#ffd98a' : '#f3e2c2'); continue; }
    ctx.fillStyle = ['#f6ead2', '#eed9b8', '#f9f2e2'][i % 3];
    ctx.fillRect(hx - hs / 2, hy - hs * 0.55, hs, hs * 0.55);
    poly(ctx, [[hx - hs * 0.62, hy - hs * 0.55], [hx, hy - hs * 1.05], [hx + hs * 0.62, hy - hs * 0.55]],
      i % 3 === 0 ? PALETTE.red : '#a8583c');
    ctx.fillStyle = night || mode === 'storm' ? '#ffcf6e' : 'rgba(255,190,90,0.85)';
    ctx.fillRect(hx - hs * 0.16, hy - hs * 0.38, hs * 0.32, hs * 0.30);
  }

  // post office + flag; gold pulse until its postmark is collected
  if (rx > 34) {
    const px = pr.sx - rx * 0.30, py = pr.sy + ry * 0.28;
    const s = clamp(52 * pr.scale, 6, 44);
    const got = (state.postmarks || []).includes(isl.id);
    if (!got) {
      const pulse = 1 + 0.18 * Math.sin(t * 3.2 + hashStr(isl.id) % 7);
      ctx.strokeStyle = 'rgba(255,196,64,0.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px, py - s * 0.3, s * 1.05 * pulse, s * 0.78 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.cream; ctx.fillRect(px - s * 0.55, py - s * 0.72, s * 1.1, s * 0.72);
    poly(ctx, [[px - s * 0.68, py - s * 0.72], [px, py - s * 1.22], [px + s * 0.68, py - s * 0.72]], PALETTE.red);
    ctx.fillStyle = '#7a4a2c'; ctx.fillRect(px - s * 0.13, py - s * 0.44, s * 0.26, s * 0.44);
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = Math.max(1.6, s * 0.06);
    ctx.beginPath(); ctx.moveTo(px + s * 0.72, py); ctx.lineTo(px + s * 0.72, py - s * 1.5); ctx.stroke();
    const wave = Math.sin(t * 6 + px) * s * 0.08;
    poly(ctx, [[px + s * 0.72, py - s * 1.5], [px + s * 1.28, py - s * 1.34 + wave], [px + s * 0.72, py - s * 1.16]], PALETTE.gold);
    if (got) { // stamp check
      ctx.strokeStyle = PALETTE.red; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(px + s * 0.95, py - s * 0.25, s * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + s * 0.80, py - s * 0.25); ctx.lineTo(px + s * 0.92, py - s * 0.12);
      ctx.lineTo(px + s * 1.12, py - s * 0.42); ctx.stroke();
    }
  }

  // lighthouse with rotating beam
  if (isl.lighthouse && rx > 22) {
    const lx = pr.sx + rx * 0.52, ly = pr.sy - ry * 0.30;
    const th = clamp(150 * pr.scale, 12, 120), tw = th * 0.20;
    const ang = t * 0.55 + (hashStr(isl.id) % 10);
    for (const dir of [0, Math.PI]) {
      const a = ang + dir, bl = th * (night ? 7.5 : 4.6);
      const grad = ctx.createLinearGradient(lx, ly - th, lx + Math.cos(a) * bl, ly - th + Math.sin(a) * bl * 0.35);
      grad.addColorStop(0, night ? 'rgba(255,230,150,0.55)' : 'rgba(255,230,150,0.30)');
      grad.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = grad;
      poly(ctx, [[lx, ly - th],
        [lx + Math.cos(a) * bl, ly - th + Math.sin(a) * bl * 0.35 - th * 0.30],
        [lx + Math.cos(a) * bl, ly - th + Math.sin(a) * bl * 0.35 + th * 0.30]], grad);
    }
    poly(ctx, [[lx - tw, ly], [lx - tw * 0.62, ly - th], [lx + tw * 0.62, ly - th], [lx + tw, ly]], '#f7efdc', 'rgba(60,44,30,0.5)', 1.5);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(lx - tw * 0.86, ly - th * 0.66, tw * 1.72, th * 0.17);
    ctx.fillRect(lx - tw * 0.72, ly - th * 0.32, tw * 1.44, th * 0.15);
    ellipse(ctx, lx, ly - th - tw * 0.4, tw * 0.75, tw * 0.75, '#ffe9a8');
    poly(ctx, [[lx - tw * 0.9, ly - th - tw * 0.7], [lx, ly - th - tw * 1.7], [lx + tw * 0.9, ly - th - tw * 0.7]], '#3c3a4a');
  }

  // harbor boats with wakes near some islands
  if (rx > 70 && hashStr(isl.id) % 3 !== 0) {
    for (let i = 0; i < 3; i++) {
      const bx = isl.x + (rng() * 2 - 1) * isl.r * 1.25, by = isl.y + isl.r * (0.75 + rng() * 0.5);
      const bp = project(state, W, H, bx, by, 0);
      if (bp.behind) continue;
      const s = clamp(46 * bp.scale, 3, 34);
      ctx.strokeStyle = 'rgba(255,250,235,0.55)'; ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath(); ctx.moveTo(bp.sx, bp.sy); ctx.lineTo(bp.sx - s * 1.5, bp.sy + s * 0.34);
      ctx.moveTo(bp.sx, bp.sy); ctx.lineTo(bp.sx - s * 1.5, bp.sy - s * 0.10); ctx.stroke();
      poly(ctx, [[bp.sx - s * 0.7, bp.sy], [bp.sx + s * 0.75, bp.sy], [bp.sx + s * 0.45, bp.sy + s * 0.30], [bp.sx - s * 0.45, bp.sy + s * 0.30]], '#8a4f30');
      poly(ctx, [[bp.sx, bp.sy - s * 0.05], [bp.sx, bp.sy - s * 1.25], [bp.sx + s * 0.62, bp.sy - s * 0.08]], '#fff6e2');
    }
  }
}

// ------------------------------------------------------------------- carrier
function drawCarrier(ctx, W, H, state, t, mode) {
  const c = CARRIER;
  const fx = Math.sin(c.heading), fy = -Math.cos(c.heading);
  const gx = Math.cos(c.heading), gy = Math.sin(c.heading);
  const P = (a, b, alt) => project(state, W, H, c.x + fx * a + gx * b, c.y + fy * a + gy * b, alt);
  const center = P(0, 0, c.deckAlt);
  if (center.behind || center.depth > 11000 || !onScreen(center, W, H, 900)) return;
  const L = c.length / 2 * 1.5, Wd = c.width / 2 * 1.5; // drawn 1.5x so deck detail reads in cockpit
  const deck = [P(-L, -Wd, c.deckAlt), P(L, -Wd, c.deckAlt), P(L, Wd, c.deckAlt), P(-L, Wd, c.deckAlt)];
  const hullB = [P(-L * 0.94, -Wd * 0.8, 0), P(L * 0.98, -Wd * 0.55, 0), P(L * 0.98, Wd * 0.55, 0), P(-L * 0.94, Wd * 0.8, 0)];
  const pts = (arr) => arr.map((p) => [p.sx, p.sy]);
  // wake + foam
  ctx.strokeStyle = 'rgba(255,250,235,0.5)'; ctx.lineWidth = clamp(center.scale * 7, 1.5, 7); ctx.lineCap = 'round';
  const w1 = P(-L * 1.9, -Wd * 1.7, 0), w2 = P(-L * 1.9, Wd * 1.7, 0), stern = P(-L, 0, 0);
  ctx.beginPath(); ctx.moveTo(stern.sx, stern.sy); ctx.lineTo(w1.sx, w1.sy);
  ctx.moveTo(stern.sx, stern.sy); ctx.lineTo(w2.sx, w2.sy); ctx.stroke();
  // hull sides (both, far side darker), then deck
  poly(ctx, [pts(deck)[3], pts(deck)[2], pts(hullB)[2], pts(hullB)[3]], mode === 'night' ? '#2c3248' : '#4c5468');
  poly(ctx, [pts(deck)[1], pts(deck)[0], pts(hullB)[0], pts(hullB)[1]], mode === 'night' ? '#232942' : '#3d4457');
  poly(ctx, [pts(deck)[0], pts(deck)[3], pts(hullB)[3], pts(hullB)[0]], '#333b50'); // stern face
  poly(ctx, pts(deck), mode === 'night' ? '#3a415c' : '#5d6474', 'rgba(20,24,38,0.8)', clamp(center.scale * 4, 1.5, 4));
  // angled landing strip + centerline
  const strip = [P(-L * 0.96, -Wd * 0.30, c.deckAlt + 2), P(L * 0.55, -Wd * 0.78, c.deckAlt + 2),
    P(L * 0.55, -Wd * 0.10, c.deckAlt + 2), P(-L * 0.96, Wd * 0.38, c.deckAlt + 2)];
  poly(ctx, pts(strip), 'rgba(38,42,56,0.85)');
  ctx.strokeStyle = 'rgba(255,244,214,0.95)'; ctx.lineWidth = clamp(center.scale * 7.5, 2, 7.5);
  ctx.setLineDash([clamp(69 * center.scale, 7, 69), clamp(51 * center.scale, 6, 51)]);
  const d1 = P(-L * 0.94, Wd * 0.04, c.deckAlt + 3), d2 = P(L * 0.53, -Wd * 0.44, c.deckAlt + 3);
  ctx.beginPath(); ctx.moveTo(d1.sx, d1.sy); ctx.lineTo(d2.sx, d2.sy); ctx.stroke(); ctx.setLineDash([]);
  // deck edge lines + big bow number
  ctx.strokeStyle = 'rgba(255,210,120,0.85)'; ctx.lineWidth = clamp(center.scale * 3.5, 1.2, 3.5);
  ctx.beginPath();
  deck.forEach((p, i) => (i ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy)));
  ctx.closePath(); ctx.stroke();
  const bow = P(L * 0.60, -Wd * 0.48, c.deckAlt + 3); // port bow, clear of the island
  ctx.fillStyle = 'rgba(255,246,224,0.92)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${clamp(115 * center.scale, 10, 54)}px system-ui, sans-serif`;
  ctx.fillText('7', bow.sx, bow.sy);
  // arrestor wires
  ctx.strokeStyle = 'rgba(18,20,30,0.9)'; ctx.lineWidth = clamp(center.scale * 6, 1.8, 6);
  for (let i = 0; i < 4; i++) {
    const a = -L * 0.62 + i * L * 0.17;
    const p1 = P(a, -Wd * 0.72, c.deckAlt + 3), p2 = P(a, Wd * 0.55, c.deckAlt + 3);
    ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
  }
  // island superstructure (starboard) with lit windows + mast
  const ib = P(L * 0.30, Wd * 0.82, c.deckAlt), it = P(L * 0.30, Wd * 0.82, c.deckAlt + 300);
  const iw = clamp(143 * center.scale, 8, 135), ih = Math.max(ib.sy - it.sy, 9) * 1.35;
  ctx.fillStyle = mode === 'night' ? '#313852' : '#6a7284';
  ctx.fillRect(ib.sx - iw / 2, ib.sy - ih, iw, ih);
  ctx.fillStyle = mode === 'night' ? '#3d4568' : '#7d8698';
  ctx.fillRect(ib.sx - iw * 0.38, ib.sy - ih * 1.22, iw * 0.76, ih * 0.24);
  // funnel behind the island + lit bridge band near the top
  ctx.fillStyle = mode === 'night' ? '#262c44' : '#454e63';
  ctx.fillRect(ib.sx + iw * 0.30, ib.sy - ih * 1.18, iw * 0.30, ih * 0.55);
  ctx.fillStyle = PALETTE.red;
  ctx.fillRect(ib.sx + iw * 0.30, ib.sy - ih * 1.18, iw * 0.30, ih * 0.10);
  ctx.fillStyle = '#ffe2a0';
  ctx.fillRect(ib.sx - iw * 0.36, ib.sy - ih * 1.16, iw * 0.72, Math.max(3, ih * 0.09));
  ctx.fillStyle = 'rgba(38,42,56,0.85)';
  for (let i = 1; i < 6; i++) ctx.fillRect(ib.sx - iw * 0.36 + (iw * 0.72 * i) / 6, ib.sy - ih * 1.16, 2, Math.max(3, ih * 0.09));
  ctx.fillStyle = '#ffd98a';
  const wrng = mulberry32(99);
  for (let i = 0; i < 14; i++) {
    const wx = ib.sx - iw * 0.4 + wrng() * iw * 0.8, wy = ib.sy - ih * (0.15 + wrng() * 0.75);
    ctx.fillRect(wx, wy, Math.max(2, iw * 0.07), Math.max(2, ih * 0.05));
  }
  // radar bar sweeping on the mast platform
  const radarA = Math.sin(t * 1.4) * 0.9;
  ctx.strokeStyle = '#2c3145'; ctx.lineWidth = Math.max(2, iw * 0.06); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ib.sx - Math.cos(radarA) * iw * 0.42, ib.sy - ih * 1.34 - Math.sin(radarA) * iw * 0.10);
  ctx.lineTo(ib.sx + Math.cos(radarA) * iw * 0.42, ib.sy - ih * 1.34 + Math.sin(radarA) * iw * 0.10);
  ctx.stroke();
  ctx.strokeStyle = '#2c3145'; ctx.lineWidth = Math.max(1.6, iw * 0.05);
  ctx.beginPath(); ctx.moveTo(ib.sx, ib.sy - ih * 1.22); ctx.lineTo(ib.sx, ib.sy - ih * 1.62); ctx.stroke();
  const blink = Math.sin(t * 4.2) > 0.25;
  ellipse(ctx, ib.sx, ib.sy - ih * 1.62, Math.max(2.4, iw * 0.07), Math.max(2.4, iw * 0.07), blink ? '#ff5a4e' : 'rgba(255,90,78,0.3)');
  // parked mail planes on deck: cream fuselage + red-tipped wing, seen from astern
  for (const a of [L * 0.62, L * 0.80]) {
    const pp = P(a, Wd * 0.55, c.deckAlt + 26), s = clamp(60 * pp.scale, 2, 40);
    if (s < 5) continue;
    poly(ctx, [[pp.sx - s, pp.sy + s * 0.10], [pp.sx - s * 0.16, pp.sy - s * 0.16],
      [pp.sx + s * 0.16, pp.sy - s * 0.16], [pp.sx + s, pp.sy + s * 0.10],
      [pp.sx + s * 0.82, pp.sy + s * 0.30], [pp.sx - s * 0.82, pp.sy + s * 0.30]],
      '#e8d9ba', 'rgba(24,26,38,0.8)', Math.max(1, s * 0.05));
    ellipse(ctx, pp.sx, pp.sy, s * 0.20, s * 0.34, '#f3ddae', 'rgba(24,26,38,0.8)', Math.max(1, s * 0.05));
    ellipse(ctx, pp.sx - s * 0.92, pp.sy + s * 0.14, s * 0.10, s * 0.10, PALETTE.red);
    ellipse(ctx, pp.sx + s * 0.92, pp.sy + s * 0.14, s * 0.10, s * 0.10, PALETTE.red);
  }
  // approach / meatball lights at the stern (skipped when practically abeam)
  const mb = P(-L * 0.98, -Wd * 1.14, c.deckAlt + 110);
  if (!mb.behind && mb.depth > 140) {
    const ms = clamp(80 * center.scale, 8, 64);
    ctx.strokeStyle = '#22263a'; ctx.lineWidth = Math.max(2, ms * 0.08);
    ctx.beginPath(); ctx.moveTo(mb.sx, mb.sy + ms * 0.85); ctx.lineTo(mb.sx, mb.sy + ms * 1.5); ctx.stroke();
    ctx.fillStyle = '#22263a'; rr(ctx, mb.sx - ms * 0.5, mb.sy - ms * 0.85, ms, ms * 1.7, ms * 0.18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,160,0.7)'; ctx.lineWidth = 1.6;
    rr(ctx, mb.sx - ms * 0.5, mb.sy - ms * 0.85, ms, ms * 1.7, ms * 0.18); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const on = i === 2;
      ellipse(ctx, mb.sx, mb.sy - ms * 0.6 + i * ms * 0.3, ms * 0.13, ms * 0.13,
        on ? '#ffd24a' : i < 2 ? 'rgba(255,90,78,0.85)' : 'rgba(120,230,150,0.85)');
    }
  }
  // deck edge lights
  for (let i = 0; i <= 8; i++) {
    const a = -L + (i / 8) * 2 * L;
    for (const b of [-Wd, Wd]) {
      const lp = P(a, b, c.deckAlt + 6);
      ellipse(ctx, lp.sx, lp.sy, clamp(11 * center.scale, 2.2, 7.5), clamp(11 * center.scale, 2.2, 7.5),
        mode === 'night' ? '#ffe2a0' : 'rgba(255,226,160,0.8)');
    }
  }
}

// ------------------------------------------------------------------ thermals
function drawThermals(ctx, W, H, state, t, mode) {
  for (const th of THERMALS) {
    const base = project(state, W, H, th.x, th.y, 0);
    if (base.behind || base.depth > 7000 || !onScreen(base, W, H, 300)) continue;
    const top = project(state, W, H, th.x, th.y, 2100);
    const w = clamp(th.r * base.scale, 8, 240);
    const near = clamp(1 - base.depth / 7000, 0.15, 1);
    // translucent column
    const grad = ctx.createLinearGradient(0, top.sy, 0, base.sy);
    grad.addColorStop(0, 'rgba(255,240,200,0)');
    grad.addColorStop(1, `rgba(255,226,160,${0.20 * near})`);
    ctx.fillStyle = grad;
    poly(ctx, [[base.sx - w, base.sy], [top.sx - w * 0.55, top.sy], [top.sx + w * 0.55, top.sy], [base.sx + w, base.sy]], grad);
    // rising helix ribbons
    for (let strand = 0; strand < 2; strand++) {
      ctx.strokeStyle = `rgba(255,${mode === 'night' ? 214 : 232},170,${0.55 * near})`;
      ctx.lineWidth = clamp(4.5 * base.scale, 1.2, 4.5); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 42; i++) {
        const f = i / 42;
        const y = lerp(base.sy, top.sy, f);
        const x = lerp(base.sx, top.sx, f) + Math.sin(f * 11 + strand * Math.PI - t * 2.6) * w * (1 - f * 0.4);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ellipse(ctx, base.sx, base.sy, w * 0.9, w * 0.24, `rgba(255,240,200,${0.16 * near})`);
  }
}

// --------------------------------------------------------------------- rings
function drawRings(ctx, W, H, state, t, mode) {
  const rings = state.rings || [];
  if (!rings.length) return;
  // route dot ribbon through the next few rings only — dots to far rings
  // just streak across the horizon and read as noise
  const nextI = Math.max(state.nextRing || 0, 0);
  ctx.fillStyle = mode === 'night' ? 'rgba(255,220,150,0.98)' : 'rgba(255,252,235,1)';
  let prev = project(state, W, H, state.plane.x, state.plane.y, state.plane.alt);
  for (let i = nextI; i < Math.min(rings.length, nextI + 3); i++) {
    const r = rings[i], pr = project(state, W, H, r.x, r.y, r.alt);
    if (!pr.behind && !prev.behind && pr.depth < 9000) {
      const steps = 14;
      for (let s = 1; s < steps; s++) {
        const f = s / steps;
        const x = lerp(prev.sx, pr.sx, f), y = lerp(prev.sy, pr.sy, f) + Math.sin(f * Math.PI) * -8;
        ellipse(ctx, x, y, 5.2, 5.2, 'rgba(255,190,70,0.55)');
        ellipse(ctx, x, y, 3.6, 3.6, ctx.fillStyle);
      }
    }
    if (!pr.behind) prev = pr;
  }
  // rings far -> near
  const order = rings.map((r, i) => ({ r, i, pr: project(state, W, H, r.x, r.y, r.alt) }))
    .filter((o) => o.i >= nextI - 1 && o.i <= nextI + 2
      && !o.pr.behind && o.pr.depth < 10000 && onScreen(o.pr, W, H, 420))
    .sort((a, b) => b.pr.depth - a.pr.depth);
  for (const { r, i, pr } of order) {
    const isNext = i === (state.nextRing || 0);
    const rx = clamp(r.r * pr.scale, 5, 330) * 1.35 * (isNext ? 1 + 0.035 * Math.sin(t * 4) : 1);
    const ry = rx * 0.86;
    let rim, glow;
    if (r.hit) { rim = 'rgba(150,230,170,0.4)'; glow = 'rgba(150,230,170,0.10)'; }
    else if (r.missed) { rim = 'rgba(200,120,110,0.45)'; glow = 'rgba(200,120,110,0.06)'; }
    else if (isNext) { rim = mode === 'night' ? '#ffb84a' : PALETTE.gold; glow = 'rgba(255,196,64,0.42)'; }
    else { rim = mode === 'night' ? 'rgba(255,190,110,0.9)' : '#2fa8a0'; glow = 'rgba(120,230,220,0.16)'; }
    ellipse(ctx, pr.sx, pr.sy, rx * 1.24, ry * 1.24, glow);
    ellipse(ctx, pr.sx, pr.sy, rx * 1.10, ry * 1.10, isNext ? 'rgba(255,220,130,0.28)' : glow);
    ctx.strokeStyle = rim; ctx.lineWidth = clamp(rx * 0.20, 3.5, 30);
    if (r.missed) ctx.setLineDash([rx * 0.22, rx * 0.16]);
    ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = isNext ? 'rgba(255,255,248,1)' : 'rgba(255,250,230,0.65)';
    ctx.lineWidth = clamp(rx * 0.075, 2, 10);
    ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2); ctx.stroke();
    if (isNext) { // bright outer white edge so the gold rim pops against sky/cloud
      ctx.strokeStyle = 'rgba(255,255,248,0.85)'; ctx.lineWidth = clamp(rx * 0.04, 1.6, 6);
      ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rx * 1.11, ry * 1.11, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // sparkles on the next ring
    if (isNext) {
      ctx.fillStyle = '#fff3cf';
      for (let s = 0; s < 6; s++) {
        const a = t * 1.6 + (s / 6) * Math.PI * 2;
        ellipse(ctx, pr.sx + Math.cos(a) * rx, pr.sy + Math.sin(a) * ry, 3.4, 3.4, '#fff3cf');
      }
      // distance label chip beside the ring (left, vertically centered) so it
      // never hides behind the top-center banner/toast stack
      const d = Math.hypot(r.x - state.plane.x, r.y - state.plane.y);
      const label = `RING ${i + 1} · ${fmtInt(Math.round(d))} m`;
      ctx.font = '700 16px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 26;
      let lx = pr.sx - rx * 1.16 - tw - 12;
      let ly = clamp(pr.sy - 15, 116, H - 60);
      if (lx < 10) { // ring hard against the left edge: fall back to above
        lx = clamp(pr.sx - tw / 2, 10, W - tw - 10);
        ly = clamp(pr.sy - ry - 52, 116, H - 60);
      }
      ctx.fillStyle = 'rgba(38,28,18,0.82)'; rr(ctx, lx, ly, tw, 30, 15); ctx.fill();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6; rr(ctx, lx, ly, tw, 30, 15); ctx.stroke();
      ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + tw / 2, ly + 16);
      // little pointer from chip to the ring rim
      ctx.strokeStyle = 'rgba(255,210,110,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (lx + tw < pr.sx - rx) { ctx.moveTo(lx + tw, ly + 15); ctx.lineTo(pr.sx - rx * 1.08, pr.sy); }
      else { ctx.moveTo(pr.sx, ly + 30); ctx.lineTo(pr.sx, pr.sy - ry - 4); }
      ctx.stroke();
    }
  }
}

// --------------------------------------------------------------------- birds
function drawBirds(ctx, W, H, state, t, mode) {
  const rng = mulberry32((state.seed || 1) * 71 + 5);
  ctx.strokeStyle = mode === 'night' ? 'rgba(200,210,240,0.6)' : 'rgba(52,44,58,0.75)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const bx = (rng() * WORLD.w + t * (14 + rng() * 20)) % WORLD.w;
    const by = rng() * WORLD.h, balt = 700 + rng() * 900;
    const pr = project(state, W, H, bx, by, balt);
    if (!onScreen(pr, W, H, 60) || pr.depth > 4200) continue;
    const s = clamp(26 * pr.scale, 3, 20);
    const flap = Math.sin(t * 7 + i * 1.7) * s * 0.45;
    ctx.lineWidth = Math.max(1.4, s * 0.14);
    ctx.beginPath();
    ctx.moveTo(pr.sx - s, pr.sy + flap); ctx.quadraticCurveTo(pr.sx - s * 0.4, pr.sy - s * 0.3, pr.sx, pr.sy);
    ctx.quadraticCurveTo(pr.sx + s * 0.4, pr.sy - s * 0.3, pr.sx + s, pr.sy + flap);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ main draw
export function drawScene(ctx, W, H, state, t) {
  const kind = (state.sortie && state.sortie.kind) || '';
  const mode = kind === 'night' ? 'night' : kind === 'storm' || kind === 'rescue' ? 'storm' : 'day';
  const { horizon, sunX, sunVisible } = drawSky(ctx, W, H, state, t, mode);
  drawSea(ctx, W, H, state, t, mode, horizon, sunX, sunVisible);
  drawClouds(ctx, W, H, state, t, mode, true); // shadows on the sea
  // islands + carrier interleaved far -> near, sorted by near-edge depth so
  // a big island's far shore can't paint over the carrier's near stern
  const items = ISLANDS.map((isl) => ({
    isl, depth: project(state, W, H, isl.x, isl.y, 0).depth - isl.r * 0.35,
  }));
  items.push({
    carrier: true,
    depth: project(state, W, H, CARRIER.x, CARRIER.y, 0).depth - CARRIER.length * 0.75,
  });
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    if (it.carrier) drawCarrier(ctx, W, H, state, t, mode);
    else drawIsland(ctx, W, H, state, t, mode, it.isl);
  }
  drawThermals(ctx, W, H, state, t, mode);
  drawClouds(ctx, W, H, state, t, mode, false);
  drawRings(ctx, W, H, state, t, mode); // rings always AFTER clouds — never hidden
  drawBirds(ctx, W, H, state, t, mode);
  if (mode === 'storm') { // subtle rain streaks
    const rng = mulberry32(60606);
    ctx.strokeStyle = 'rgba(220,235,245,0.35)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = rng() * (W + 200) - 100;
      const y = (rng() * H + t * 620) % (H + 60) - 30;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 30); ctx.stroke();
    }
  }
  // gentle golden vignette to seat the frame
  const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.5, H * 0.95);
  vg.addColorStop(0, 'rgba(60,30,10,0)'); vg.addColorStop(1, mode === 'night' ? 'rgba(4,6,24,0.42)' : 'rgba(70,34,8,0.26)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

// --------------------------------------------------------------------- chart
export function drawChart(ctx, x, y, w, h, state, opts) {
  const labels = !!(opts && opts.labels);
  ctx.save();
  rr(ctx, x, y, w, h, Math.min(14, w * 0.05)); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#bfe0da'); g.addColorStop(1, '#7fb8bc');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // latitude graticule
  ctx.strokeStyle = 'rgba(255,252,240,0.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(x + (w / 6) * i, y); ctx.lineTo(x + (w / 6) * i, y + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + (h / 5) * i); ctx.lineTo(x + w, y + (h / 5) * i); ctx.stroke();
  }
  const pad = Math.min(w, h) * 0.045;
  const mx = (wx) => x + pad + (wx / WORLD.w) * (w - pad * 2);
  const my = (wy) => y + pad + (wy / WORLD.h) * (h - pad * 2);
  const sxu = (w - pad * 2) / WORLD.w, syu = (h - pad * 2) / WORLD.h;
  // thermals: spiral marks
  ctx.strokeStyle = 'rgba(196,130,40,0.85)'; ctx.lineWidth = Math.max(1.2, w * 0.004);
  for (const th of THERMALS) {
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const f = i / 30, a = f * Math.PI * 5, r = f * Math.min(w, h) * 0.028;
      const px = mx(th.x) + Math.cos(a) * r, py = my(th.y) + Math.sin(a) * r;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  // islands (labels collected and drawn after every island, so a neighbour
  // island can never paint over a name)
  const labelJobs = [];
  ISLANDS.forEach((isl, islIdx) => {
    const ix = mx(isl.x), iy = my(isl.y);
    const irx = Math.max(isl.r * sxu, 3), iry = Math.max(isl.r * syu, 2.4);
    const rng = mulberry32(hashStr(isl.id) + 3);
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2, wob = 0.82 + rng() * 0.36;
      const px = ix + Math.cos(a) * irx * wob, py = iy + Math.sin(a) * iry * wob;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.sand; ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    ellipse(ctx, ix, iy, irx * 0.68, iry * 0.68, isl.h > 350 ? '#7d9a5c' : PALETTE.grass);
    if (isl.airfield) ellipse(ctx, ix, iy, Math.max(2.6, w * 0.008), Math.max(2.6, w * 0.008), '#fff6e2');
    if (isl.lighthouse) {
      ctx.fillStyle = PALETTE.red;
      const s = Math.max(3, w * 0.011);
      poly(ctx, [[ix - s, iy - iry * 0.5], [ix + s, iy - iry * 0.5], [ix, iy - iry * 0.5 - s * 1.5]], PALETTE.red);
    }
    if ((state.postmarks || []).includes(isl.id)) { // gold filled stamp + white check, perforated edge
      const s = clamp(Math.min(w, h) * 0.045, 7, 26);
      const cxp = ix + irx * 0.55, cyp = iy - iry * 0.55, r = s * 0.62;
      ellipse(ctx, cxp, cyp, r, r, PALETTE.gold, 'rgba(146,96,14,0.9)', Math.max(1.2, s * 0.08));
      ctx.fillStyle = '#fffaf0'; // perforation dots around the rim
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ellipse(ctx, cxp + Math.cos(a) * r * 0.86, cyp + Math.sin(a) * r * 0.86,
          Math.max(0.9, s * 0.055), Math.max(0.9, s * 0.055), '#fffaf0');
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.8, s * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cxp - s * 0.30, cyp + s * 0.02);
      ctx.lineTo(cxp - s * 0.08, cyp + s * 0.24);
      ctx.lineTo(cxp + s * 0.34, cyp - s * 0.26);
      ctx.stroke();
    }
    if (labels) {
      const above = islIdx % 2 === 0; // alternate above/below to avoid label collisions
      labelJobs.push({
        name: isl.name, ix, above,
        ly: above ? iy - iry * 0.78 - 2 : iy + iry * 0.78 + 2,
      });
    }
  });
  for (const job of labelJobs) {
    ctx.font = `600 ${clamp(w * 0.016, 10, 12)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = job.above ? 'bottom' : 'top';
    ctx.strokeStyle = 'rgba(255,252,242,0.92)'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    ctx.strokeText(job.name, job.ix, job.ly); // white halo
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(job.name, job.ix, job.ly);
  }
  // route dashes through rings
  const rings = state.rings || [];
  if (rings.length) {
    ctx.strokeStyle = 'rgba(178,52,44,0.85)'; ctx.lineWidth = Math.max(1.6, w * 0.005);
    ctx.setLineDash([Math.max(5, w * 0.016), Math.max(4, w * 0.012)]);
    ctx.beginPath();
    ctx.moveTo(mx(state.plane.x), my(state.plane.y));
    for (const r of rings) ctx.lineTo(mx(r.x), my(r.y));
    ctx.stroke(); ctx.setLineDash([]);
    rings.forEach((r, i) => {
      const isNext = i === (state.nextRing || 0);
      const s = clamp(Math.min(w, h) * (isNext ? 0.034 : 0.024), 4, 18);
      ctx.strokeStyle = r.hit ? 'rgba(70,160,90,0.8)' : isNext ? PALETTE.gold : '#2fa8a0';
      ctx.lineWidth = Math.max(1.8, s * 0.34);
      ctx.beginPath(); ctx.arc(mx(r.x), my(r.y), s, 0, Math.PI * 2); ctx.stroke();
      if (labels) {
        ctx.font = `800 ${clamp(s * 1.15, 10, 18)}px system-ui, sans-serif`;
        ctx.fillStyle = PALETTE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), mx(r.x), my(r.y) + 1);
      }
    });
  }
  // carrier mark
  ctx.save();
  ctx.translate(mx(CARRIER.x), my(CARRIER.y)); ctx.rotate(CARRIER.heading);
  const cl = Math.max(CARRIER.length * syu, 10), cw = Math.max(CARRIER.width * sxu, 4);
  ctx.fillStyle = '#46506a'; ctx.fillRect(-cw / 2, -cl / 2, cw, cl);
  ctx.strokeStyle = '#fff2d8'; ctx.lineWidth = 1.4; ctx.strokeRect(-cw / 2, -cl / 2, cw, cl);
  ctx.restore();
  if (labels) {
    ctx.font = `700 ${clamp(w * 0.024, 11, 19)}px Georgia, serif`;
    ctx.fillStyle = PALETTE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(CARRIER.name, mx(CARRIER.x), my(CARRIER.y) + Math.max(CARRIER.length * syu, 10) / 2 + 3);
  }
  // plane arrow
  ctx.save();
  ctx.translate(mx(state.plane.x), my(state.plane.y)); ctx.rotate(state.plane.heading);
  const as = clamp(Math.min(w, h) * 0.030, 5, 8); // ~14px arrow, not a giant triangle
  poly(ctx, [[0, -as], [as * 0.72, as * 0.85], [0, as * 0.42], [-as * 0.72, as * 0.85]],
    PALETTE.red, '#fff6e2', 1.8);
  ctx.restore();
  // north arrow
  ctx.fillStyle = PALETTE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${clamp(Math.min(w, h) * 0.07, 12, 26)}px Georgia, serif`;
  const nx = x + w - pad - 12, ny = y + pad + 14;
  ctx.fillText('N', nx, ny - clamp(Math.min(w, h) * 0.05, 10, 22));
  poly(ctx, [[nx, ny - 4], [nx + 6, ny + 14], [nx, ny + 8], [nx - 6, ny + 14]], PALETTE.ink);
  ctx.restore();
  // paper border
  ctx.strokeStyle = 'rgba(90,64,36,0.85)'; ctx.lineWidth = 2;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, Math.min(14, w * 0.05)); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,230,0.7)'; ctx.lineWidth = 1;
  rr(ctx, x + 4, y + 4, w - 8, h - 8, Math.min(11, w * 0.04)); ctx.stroke();
}
