// Tideline Post — Golden-Hour Island Mail. Entry point, game loop, input,
// toast queue, persistence, and deterministic shot staging for QA captures.

import { SORTIES, CARRIER, clamp, fmtInt } from './config.js';
import { createFlight, stepFlight, finishSortie } from './flight-model.js';
import { drawScene } from './render-world.js';
import { drawChasePlane, drawCockpit } from './render-aircraft.js';
import { drawHUD } from './render-hud.js';
import { drawMissions, drawDebrief, drawHelp } from './screens.js';
import { createAudio } from './audio.js';

const W = 1280;
const H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = parseInt(params.get('seed'), 10);
const seed = Number.isFinite(seedParam) ? seedParam : 1;
const shot = params.get('shot');

const audio = createAudio();
let muted = false;

// ---- persistent progress (guarded; the game must run without storage) ----
const SAVE_KEY = 'tideline-post-progress-v1';
const ui = { selected: 0, postmarks: [], medals: {}, bestScores: {}, seed };
try {
  const saved = JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null');
  if (saved) {
    ui.postmarks = Array.isArray(saved.postmarks) ? saved.postmarks : [];
    ui.medals = saved.medals || {};
    ui.bestScores = saved.bestScores || {};
  }
} catch (err) { /* fresh album */ }

function saveProgress() {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      postmarks: ui.postmarks,
      medals: ui.medals,
      bestScores: ui.bestScores,
    }));
  } catch (err) { /* storage unavailable; play on */ }
}

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

// ---- runtime state ----
let mode = 'missions'; // 'missions' | 'flying' | 'debrief'
let state = null;
let elapsed = 0;
let lastFrame = performance.now();
let gearPressed = false;
let pendingWheelDelta = 0;
let dropPressed = false;
let endTimer = null;
let resultSaved = false;
let lastBannerKey = '';
const keys = new Set();
const pointer = { down: false, x: W / 2, y: H / 2 };
const toastQueue = [];
let toastUntil = 0;

function sortieTitle(sortie) {
  return (sortie && sortie.title) || 'Sortie';
}

function setBannerFor(stateObj) {
  const rings = stateObj.rings || [];
  const next = stateObj.nextRing || 0;
  let key;
  let banner;
  if (rings.length && next < rings.length) {
    key = `ring-${next}`;
    banner = `${sortieTitle(stateObj.sortie).toUpperCase()} — RING ${next + 1} OF ${rings.length}`;
  } else if (stateObj.objective && stateObj.objective.label) {
    key = `obj-${stateObj.objective.label}`;
    banner = stateObj.objective.label.toUpperCase();
  } else {
    key = 'free';
    banner = sortieTitle(stateObj.sortie).toUpperCase();
  }
  if (key !== lastBannerKey) {
    lastBannerKey = key;
    stateObj.banner = banner;
  }
}

function startSortie(index) {
  const sortie = SORTIES[Math.max(0, Math.min(SORTIES.length - 1, index))];
  ui.selected = SORTIES.indexOf(sortie);
  state = createFlight(sortie.id, seed);
  state.muted = muted;
  gearPressed = false;
  pendingWheelDelta = 0;
  dropPressed = false;
  endTimer = null;
  resultSaved = false;
  lastBannerKey = '';
  toastQueue.length = 0;
  toastUntil = 0;
  setBannerFor(state);
  mode = 'flying';
  audio.resume();
  audio.setMuted(muted);
  announce(`Flying ${sortieTitle(sortie)}. ${sortie.brief || ''}`);
}

function normalizeEvent(ev) {
  if (typeof ev === 'string') return { kind: 'info', text: ev, sub: '' };
  if (!ev || typeof ev !== 'object') return null;
  const kind = String(ev.kind || ev.type || 'info');
  let text = String(ev.text || ev.label || ev.message || kind);
  const points = ev.points != null ? ev.points : ev.score;
  if (points && !text.includes('+')) text += ` +${fmtInt(points)}`;
  const sub = String(ev.sub || ev.detail || '');
  return { kind, text, sub };
}

function handleEvents(events) {
  if (!Array.isArray(events)) return;
  for (const raw of events) {
    const ev = normalizeEvent(raw);
    if (!ev) continue;
    toastQueue.push({ text: ev.text, sub: ev.sub });
    const k = ev.kind.toLowerCase();
    if (k.includes('bullseye')) audio.chime('bullseye');
    else if (k.includes('postmark')) { audio.stamp(); audio.chime('postmark'); }
    else if (k.includes('ring')) audio.chime('ring');
    else if (k.includes('objective') || k.includes('complete')) audio.chime('objective');
    else if (k.includes('stall')) audio.chime('stall');
    else if (k.includes('crash') || k.includes('hard')) audio.thud();
    else if (k.includes('land')) { audio.thud(); audio.chime('landing'); }
    announce(ev.sub ? `${ev.text} — ${ev.sub}` : ev.text);
  }
}

function updateToast(now) {
  if (!state) return;
  if (now < toastUntil) return;
  const next = toastQueue.shift();
  if (next) {
    state.toast = next;
    toastUntil = now + 2.6;
  } else if (state.toast) {
    state.toast = null;
  }
}

function buildInput(dt) {
  let pitch = 0;
  let bank = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) bank += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) bank -= 1;

  if (pointer.down) {
    pitch += clamp((H / 2 - pointer.y) / 230, -1, 1);
    bank += clamp((pointer.x - W / 2) / 280, -1, 1);
  }
  pitch = clamp(pitch, -1, 1);
  bank = clamp(bank, -1, 1);

  let throttleAxis = 0;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal') || keys.has('NumpadAdd')) throttleAxis += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus') || keys.has('NumpadSubtract')) throttleAxis -= 1;

  // Flight-model contract: input is {pitch, bank, throttleDelta, drop, gear}.
  // throttleDelta is a rate the model integrates over dt; gear is a toggle
  // edge (true for exactly one step). The model owns plane.throttle/gear —
  // main never re-asserts them.
  let throttleDelta = throttleAxis;
  if (pendingWheelDelta !== 0 && dt > 0) {
    throttleDelta += clamp(pendingWheelDelta / dt, -2.5, 2.5);
    pendingWheelDelta = 0;
  }

  const input = {
    pitch,
    bank,
    throttleDelta,
    drop: dropPressed,
    gear: gearPressed,
  };
  dropPressed = false;
  gearPressed = false;
  return input;
}

function finishFlight() {
  if (!state.result) {
    try {
      state.result = finishSortie(state);
    } catch (err) {
      state.result = null;
    }
  }
  if (!resultSaved) {
    resultSaved = true;
    const result = state.result || {};
    const sortieId = result.sortieId || (state.sortie && state.sortie.id);
    const medalRank = { S: 4, A: 3, B: 2, C: 1 };
    if (sortieId && result.medal) {
      const prev = ui.medals[sortieId];
      if (!prev || (medalRank[result.medal] || 0) > (medalRank[prev] || 0)) {
        ui.medals[sortieId] = result.medal;
      }
    }
    const score = result.score != null ? result.score : state.score;
    if (sortieId && score != null) {
      ui.bestScores[sortieId] = Math.max(ui.bestScores[sortieId] || 0, score);
    }
    const earned = Array.isArray(result.postmarks) ? result.postmarks : state.postmarks || [];
    for (const id of earned) {
      if (!ui.postmarks.includes(id)) ui.postmarks.push(id);
    }
    saveProgress();
  }
  mode = 'debrief';
  audio.engine(0, 0);
  announce(`Debrief — ${sortieTitle(state.sortie)} complete. Press Enter for the mission board, R to fly again.`);
}

function stepFlying(dt) {
  if (!state || state.paused || state.help) return;
  const input = buildInput(dt);
  const events = stepFlight(state, input, dt);
  handleEvents(events);
  setBannerFor(state);
  updateToast(elapsed);
  if (state.plane) audio.engine(state.plane.throttle, state.plane.speed);

  if (state.phase === 'landed' || state.phase === 'crashed') {
    if (endTimer == null) endTimer = 1.2;
    endTimer -= dt;
    if (endTimer <= 0) finishFlight();
  }
}

function drawPausedOverlay() {
  ctx.save();
  ctx.fillStyle = 'rgba(28,16,20,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 8);
  ctx.font = '400 18px Georgia, "Times New Roman", serif';
  ctx.fillText('P or Esc — back to the sky · R — restart sortie', W / 2, H / 2 + 30);
  ctx.restore();
}

function draw() {
  if (mode === 'missions') {
    drawMissions(ctx, W, H, ui);
  } else if (mode === 'debrief' && state) {
    drawDebrief(ctx, W, H, state);
  } else if (state) {
    drawScene(ctx, W, H, state, elapsed);
    if (state.view === 'cockpit') drawCockpit(ctx, W, H, state, elapsed);
    else drawChasePlane(ctx, W, H, state, elapsed);
    drawHUD(ctx, W, H, state, elapsed);
    if (state.help) drawHelp(ctx, W, H);
    else if (state.paused) drawPausedOverlay();
  }
}

function loop(now) {
  const dt = clamp((now - lastFrame) / 1000, 0, 1 / 30);
  lastFrame = now;
  elapsed += dt;
  if (mode === 'flying') stepFlying(dt);
  draw();
  window.requestAnimationFrame(loop);
}

// ---- input wiring ----
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }
  if (e.repeat) { keys.add(code); return; }
  keys.add(code);
  audio.resume();

  if (code === 'KeyM') {
    muted = !muted;
    audio.setMuted(muted);
    if (state) state.muted = muted;
    announce(muted ? 'Sound muted.' : 'Sound on.');
    return;
  }

  if (mode === 'missions') {
    if (code === 'ArrowUp' || code === 'KeyW') {
      ui.selected = (ui.selected + SORTIES.length - 1) % SORTIES.length;
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      ui.selected = (ui.selected + 1) % SORTIES.length;
    } else if (code === 'Enter' || code === 'NumpadEnter') {
      startSortie(ui.selected);
    }
    return;
  }

  if (mode === 'debrief') {
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Escape') {
      mode = 'missions';
      announce('Mission board. Choose a sortie.');
    } else if (code === 'KeyR') {
      startSortie(ui.selected);
    }
    return;
  }

  // Flying.
  if (!state) return;
  if (code === 'KeyH') {
    state.help = !state.help;
  } else if (code === 'KeyP') {
    state.paused = !state.paused;
  } else if (code === 'Escape') {
    if (state.help) state.help = false;
    else state.paused = !state.paused;
  } else if (code === 'KeyC') {
    state.view = state.view === 'cockpit' ? 'chase' : 'cockpit';
    announce(state.view === 'cockpit' ? 'Cockpit view.' : 'Chase view.');
  } else if (code === 'KeyG') {
    // Toggle edge: consumed by the next stepFlight input, model flips gear.
    gearPressed = true;
    announce(state.plane && state.plane.gear ? 'Gear up.' : 'Gear down.');
  } else if (code === 'Space') {
    dropPressed = true;
  } else if (code === 'KeyR') {
    startSortie(ui.selected);
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * W;
  pointer.y = ((e.clientY - rect.top) / rect.height) * H;
}
canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  pointer.down = true;
  pointerPos(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (pointer.down) pointerPos(e);
});
canvas.addEventListener('pointerup', () => { pointer.down = false; });
canvas.addEventListener('pointercancel', () => { pointer.down = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  pendingWheelDelta = clamp(pendingWheelDelta - Math.sign(e.deltaY) * 0.06, -0.3, 0.3);
}, { passive: false });

// ---- deterministic shot staging (QA captures; one frame, no loop/audio) ----
function stageShot(name) {
  const t = 12.5;
  if (name === 'flight') {
    state = createFlight('dawn', seed);
    const p = state.plane;
    Object.assign(p, {
      x: 4450, y: 5850, alt: 2100, speed: 118, heading: 0.78,
      vs: 240, throttle: 0.68, bank: 0.34, gear: false, fuel: 82, hull: 100,
    });
    p.fuel = 82;
    p.hull = 100;
    state.score = 18450;
    state.combo = 4.0;
    state.bestCombo = 4.0;
    state.ringsHit = 5;
    state.bullseyes = 3;
    state.nextRing = 5;
    for (let i = 0; i < 5 && i < state.rings.length; i++) state.rings[i].hit = true;
    const dx = Math.sin(p.heading);
    const dy = -Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const ry = Math.sin(p.heading);
    const place = (ring, ahead, lateral, alt) => {
      if (!ring) return;
      ring.x = p.x + dx * ahead + rx * lateral;
      ring.y = p.y + dy * ahead + ry * lateral;
      ring.alt = alt;
      ring.hit = false;
      ring.missed = false;
    };
    place(state.rings[5], 1150, 0, 2180);
    place(state.rings[6], 2450, -920, 2480);
    place(state.rings[7], 3700, 780, 2380);
    state.postmarks = ['port-tideline', 'gullrest', 'amber-cay'];
    state.toast = { text: 'BULLSEYE +2,000', sub: 'Combo x4.0 · Postmarks 3/20' };
    state.banner = 'DAWN POST RUN — RING 6 OF 14';
    state.view = 'chase';
    drawScene(ctx, W, H, state, t);
    drawChasePlane(ctx, W, H, state, t);
    drawHUD(ctx, W, H, state, t);
  } else if (name === 'cockpit') {
    state = createFlight('carrier', seed);
    Object.assign(state.plane, {
      x: CARRIER.x - 1350, y: CARRIER.y + 30, alt: 390, speed: 102,
      heading: Math.PI / 2, vs: -300, throttle: 0.44, gear: true, fuel: 64, hull: 96,
    });
    state.plane.fuel = 64;
    state.plane.hull = 96;
    state.fuel = 64;
    state.hull = 96;
    state.score = 22100;
    state.combo = 3.0;
    state.bestCombo = 3.0;
    state.ringsHit = 11;
    state.nextRing = 11;
    for (let i = 0; i < 11 && i < state.rings.length; i++) state.rings[i].hit = true;
    // Remaining rings sit behind the aircraft on final, so no stray ring arc
    // floats over the carrier in the capture.
    for (let i = 11; i < state.rings.length; i++) {
      state.rings[i].x = CARRIER.x - 3200;
      state.rings[i].y = CARRIER.y + 400;
      state.rings[i].alt = 900;
    }
    state.postmarks = ['port-tideline', 'gullrest', 'amber-cay', 'saffron-shoal', 'brinewatch', 'kestrel-rock'];
    state.banner = 'ON FINAL — CSV TIDELINE';
    state.toast = { text: 'POSTMARK · Brinewatch', sub: 'Album 6/20 · Gear down' };
    if (state.flare) state.flare.prompt = false;
    state.view = 'cockpit';
    drawScene(ctx, W, H, state, t);
    drawCockpit(ctx, W, H, state, t);
    drawHUD(ctx, W, H, state, t);
  } else if (name === 'missions') {
    drawMissions(ctx, W, H, {
      selected: 0,
      postmarks: ['port-tideline', 'gullrest', 'amber-cay', 'saffron-shoal', 'brinewatch',
        'kestrel-rock', 'velvet-atoll', 'mother-of-pearl', 'cinder-holm'],
      medals: { dawn: 'S', cargo: 'A', fire: 'B' },
      bestScores: { dawn: 28850, cargo: 24100, fire: 19750 },
      seed,
    });
  } else if (name === 'debrief') {
    state = createFlight('dawn', seed);
    const postmarks = ['port-tideline', 'gullrest', 'amber-cay', 'saffron-shoal', 'brinewatch', 'kestrel-rock'];
    const breakdown = { rings: 21300, postmarks: 3000, objective: 2500, landing: 1500, timeBonus: 550 };
    const recorder = [];
    for (let i = 0; i < 60; i++) {
      const f = i / 59;
      recorder.push({
        t: f * 128,
        alt: 1750 + Math.sin(f * Math.PI * 2.4) * 850,
        speed: 115 + Math.sin(f * Math.PI * 3.1 + 0.6) * 20,
        score: Math.round(28850 * f),
      });
    }
    state.time = 128;
    state.score = 28850;
    state.breakdown = breakdown;
    state.ringsHit = 13;
    state.bullseyes = 6;
    state.bestCombo = 5.5;
    state.postmarks = postmarks;
    if (state.flare) state.flare.grade = 'GREASER';
    state.recorder = recorder;
    state.result = {
      sortieId: 'dawn',
      title: state.sortie ? state.sortie.title : 'Dawn Post Run',
      score: 28850,
      breakdown,
      medal: 'S',
      par: state.sortie ? state.sortie.par : 150,
      time: 128,
      ringsHit: 13,
      bullseyes: 6,
      postmarks,
      bestCombo: 5.5,
      flareGrade: 'GREASER',
      recorder,
    };
    drawDebrief(ctx, W, H, state);
  } else {
    drawMissions(ctx, W, H, ui);
  }
  document.title = `Tideline Post — shot: ${name}`;
  window.__shotReady = true;
}

if (shot) {
  stageShot(shot);
} else {
  announce('Tideline Post — choose a sortie on the mission board, Enter to fly.');
  window.requestAnimationFrame(loop);
}
