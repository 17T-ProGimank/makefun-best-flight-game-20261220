// TIDELINE POST — main loop and sortie state machine.
// Menu → fly objectives (rings, drops, rescue, landing) → medal debrief.
import { PALETTE, clamp, bearingTo, distance2d } from "./config.js";
import { createPlane, stepFlight, simulateDrop, dropAimPoint, carrierTrapQuality } from "./flight-model.js";
import { SORTIES, buildObjectives, createScoreState, awardPoints, breakCombo, medalFor } from "./missions.js";
import { ALL_RINGS, routeById, ringPassQuality } from "./routes-rings.js";
import { skyFor, drawSky, drawOcean, drawIslands, drawRunwaysAndCarrier,
  drawRings, drawDropTarget, drawRescueRaft, drawRain, drawFallingDrops } from "./render-sky-terrain.js";
import { drawChaseAircraft } from "./render-aircraft.js";
import { drawHud, drawCockpit } from "./render-cockpit-hud.js";
import { drawMissionSelect, drawDebrief, drawHelpOverlay, drawPauseOverlay, drawCrashOverlay } from "./screens.js";
import { FlightInput } from "./input.js";
import { TidelineAudio } from "./audio.js";
import { stagedSetup } from "./shot-staging.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusLine = document.getElementById("status");
const input = new FlightInput(canvas);
const audio = new TidelineAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get("shot");

const state = {
  mode: "menu", selected: 0, sortie: SORTIES[0], objectives: [], objectiveIndex: 0,
  plane: createPlane(SORTIES[0].spawn), score: createScoreState(), view: "chase",
  elapsed: 0, time: 0, paused: false, help: false, flash: null, drops: [],
  trace: [], traceTimer: 0, rescueHold: 0, freeRingsHit: new Set(),
  medals: loadMedals(), result: null, routeRings: [], stallBuzzTimer: 0,
};

function loadMedals() {
  try { return JSON.parse(localStorage.getItem("tideline-post-medals") ?? "{}"); }
  catch { return {}; }
}
function saveMedals() {
  try { localStorage.setItem("tideline-post-medals", JSON.stringify(state.medals)); } catch { /* private mode */ }
}

function resizeCanvas() {
  canvas.width = Math.max(900, window.innerWidth);
  canvas.height = Math.max(560, window.innerHeight);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function startSortie(sortie) {
  state.sortie = sortie;
  state.objectives = buildObjectives(sortie);
  state.objectiveIndex = 0;
  state.plane = createPlane({ ...sortie.spawn,
    windKt: sortie.sky === "storm" ? 26 : 9,
    windFromDeg: sortie.sky === "storm" ? 285 : 250 });
  state.score = createScoreState();
  state.elapsed = 0; state.drops = []; state.trace = [];
  state.rescueHold = 0; state.freeRingsHit = new Set();
  state.paused = false; state.mode = "fly";
  state.routeRings = sortie.routeId ? routeById(sortie.routeId).rings
    : ALL_RINGS;
  setFlash(sortie.name.replace(/^\d+ · /, "").toUpperCase(), sortie.brief, PALETTE.gold);
  statusLine.textContent = `${sortie.name}. ${sortie.brief}`;
  audio.ensureStarted();
}

function currentObjective() { return state.objectives[state.objectiveIndex] ?? null; }
function setFlash(text, sub = "", colour = PALETTE.gold) {
  state.flash = { text, sub, colour, ttl: 2.6 };
}

function completeObjective(points, quality, headline, sub) {
  const earned = awardPoints(state.score, points, quality, headline);
  setFlash(`${headline} +${earned.toLocaleString("en-US")}`,
    `${sub} · combo ×${state.score.combo.toFixed(1)}`,
    quality === "bullseye" ? PALETTE.gold : PALETTE.teal);
  state.objectiveIndex += 1;
  state.rescueHold = 0;
  if (state.objectiveIndex >= state.objectives.length &&
      state.sortie.kind !== "free") finishSortie();
}

function finishSortie() {
  const verdict = medalFor(state.score.points, state.sortie.parSeconds,
    state.elapsed, state.plane.hull);
  state.result = {
    sortie: state.sortie, ...verdict, points: state.score.points,
    elapsed: state.elapsed, ringsHit: state.score.ringsHit,
    bullseyes: state.score.bullseyes, drops: state.score.drops,
    bestCombo: state.score.bestCombo, fuel: state.plane.fuel, hull: state.plane.hull,
    landingLabel: state.plane.lastTouchdown?.label ?? "Still airborne — mail delivered",
    objectivesDone: Math.min(state.objectiveIndex, state.objectives.length),
    objectivesTotal: state.objectives.length,
    headline: verdict.medal === "S" ? "The dawn mail beat the tide home."
      : verdict.medal === "A" ? "A postmaster's flight."
      : verdict.medal === "B" ? "Delivered, with stories to tell."
      : "Delivered. The plane has opinions.",
    trace: state.trace.length > 4 ? state.trace : syntheticTrace(),
  };
  const previous = state.medals[state.sortie.id];
  if (!previous || "SABC".indexOf(verdict.medal) < "SABC".indexOf(previous)) {
    state.medals[state.sortie.id] = verdict.medal; saveMedals();
  }
  state.mode = "debrief";
  audio.medalFanfare();
  statusLine.textContent = `Sortie complete. Medal ${verdict.medal}, total ${verdict.total}.`;
}

function syntheticTrace() {
  const trace = [];
  for (let i = 0; i < 60; i++) {
    const t = i / 59;
    trace.push({ altFt: 300 + Math.sin(t * Math.PI) * 1400, speedKt: 100 + Math.sin(t * 6) * 34 });
  }
  return trace;
}

function handleCommands(commands) {
  for (const key of commands) {
    if (key === "m") { audio.ensureStarted(); setFlash(audio.toggleMute() ? "SOUND OFF" : "SOUND ON"); continue; }
    if (key === "h") { state.help = !state.help; continue; }
    if (state.help && (key === "escape" || key === "enter")) { state.help = false; continue; }
    if (state.mode === "menu") {
      if (key === "arrowdown" || key === "s") state.selected = (state.selected + 1) % SORTIES.length;
      if (key === "arrowup" || key === "w") state.selected = (state.selected + SORTIES.length - 1) % SORTIES.length;
      if (key === "enter" || key === " ") startSortie(SORTIES[state.selected]);
      if (/^[1-8]$/.test(key)) { state.selected = Number(key) - 1; startSortie(SORTIES[state.selected]); }
    } else if (state.mode === "debrief") {
      if (key === "enter") startSortie(state.sortie);
      if (key === "escape") state.mode = "menu";
    } else if (state.mode === "fly") {
      if (key === "c") state.view = state.view === "chase" ? "cockpit" : "chase";
      if (key === "p" || key === "escape") {
        if (state.paused && key === "escape") state.mode = "menu";
        else state.paused = !state.paused;
      }
      if (key === "r" && state.plane.crashed) startSortie(state.sortie);
      if (key === " " && !state.paused) releaseDrop();
      if (key === "throttle-up") state.plane.throttle = clamp(state.plane.throttle + 0.08, 0, 1);
      if (key === "throttle-down") state.plane.throttle = clamp(state.plane.throttle - 0.08, 0, 1);
      if (key === "pointer") audio.ensureStarted();
    }
  }
}

function releaseDrop() {
  const objective = currentObjective();
  const isDropObjective = objective?.type === "drop";
  const kind = isDropObjective ? objective.dropKind : "cargo";
  const target = isDropObjective ? objective.target
    : { x: state.plane.x, z: state.plane.z, altFt: 0, radius: 1, label: "open sea" };
  const outcome = simulateDrop(state.plane, target, kind);
  state.drops.push({ kind, x: state.plane.x, z: state.plane.z, altFt: state.plane.altFt,
    landX: outcome.landX, landZ: outcome.landZ, targetAltFt: target.altFt ?? 0,
    t: 0, duration: Math.max(1.1, outcome.fallSeconds), outcome, scored: isDropObjective });
  audio.dropWhistle();
  setFlash(kind === "water" ? "WATER AWAY" : "CARGO AWAY",
    isDropObjective ? target.label : "No drop objective — practice splash", PALETTE.teal);
}

function updateDrops(dt) {
  for (const drop of state.drops) {
    drop.t += dt;
    const f = clamp(drop.t / drop.duration, 0, 1);
    drop.x += (drop.landX - drop.x) * Math.min(1, dt * 2.4);
    drop.z += (drop.landZ - drop.z) * Math.min(1, dt * 2.4);
    drop.altFt = Math.max(drop.targetAltFt, drop.altFt - dt * 620);
    if (f >= 1 && !drop.landed) {
      drop.landed = true; drop.splash = 0.4; audio.splash();
      if (drop.scored) {
        if (drop.outcome.points > 0) {
          state.score.drops += 1;
          completeObjective(drop.outcome.points,
            drop.outcome.points >= 1100 ? "bullseye" : "clean",
            drop.outcome.grade, `Miss distance ${drop.outcome.missUnits} m`);
        } else {
          breakCombo(state.score);
          setFlash("DROP MISSED", `${drop.outcome.missUnits} m wide — line up the gold aim reticle`, PALETTE.red);
        }
      }
    }
    if (drop.splash) drop.splash += dt * 2.2;
  }
  state.drops = state.drops.filter((d) => d.t < d.duration + 1.6);
}

function checkRingObjective() {
  const objective = currentObjective();
  if (state.sortie.kind === "free") {
    for (const ring of ALL_RINGS) {
      if (state.freeRingsHit.has(ring.globalIndex)) continue;
      const quality = ringPassQuality(ring, state.plane);
      if (quality) {
        state.freeRingsHit.add(ring.globalIndex);
        state.score.ringsHit += 1;
        if (quality.grade === "BULLSEYE") state.score.bullseyes += 1;
        const earned = awardPoints(state.score, quality.points,
          quality.grade === "BULLSEYE" ? "bullseye" : quality.grade === "CLEAN" ? "clean" : "graze",
          quality.grade);
        setFlash(`${quality.grade} +${earned}`, `${state.freeRingsHit.size}/84 rings · ${ring.routeName}`,
          PALETTE.gold);
        audio.ringChime(quality.grade === "BULLSEYE");
      }
    }
    return;
  }
  if (objective?.type !== "ring") return;
  const quality = ringPassQuality(objective.ring, state.plane);
  if (quality) {
    state.score.ringsHit += 1;
    if (quality.grade === "BULLSEYE") state.score.bullseyes += 1;
    audio.ringChime(quality.grade === "BULLSEYE");
    completeObjective(quality.points,
      quality.grade === "BULLSEYE" ? "bullseye" : quality.grade === "CLEAN" ? "clean" : "graze",
      quality.grade, objective.label);
  }
}

function checkRescueObjective(dt) {
  const objective = currentObjective();
  if (objective?.type !== "rescue") return;
  const raft = objective.target;
  const near = distance2d(state.plane.x, state.plane.z, raft.x, raft.z) < raft.radius;
  if (near && state.plane.altFt < 350 && state.plane.speedKt < 132) {
    state.rescueHold += dt;
    setFlash("RESCUE PASS — HOLD IT STEADY",
      `${state.rescueHold.toFixed(1)} / ${objective.holdSeconds}s low and slow`, PALETTE.teal);
    if (state.rescueHold >= objective.holdSeconds) {
      completeObjective(1400, "bullseye", "SURVIVORS SPOTTED", "Raft marked for the launch");
    }
  } else {
    state.rescueHold = Math.max(0, state.rescueHold - dt * 0.7);
  }
}

function handleTouchdown() {
  const plane = state.plane;
  if (!plane.justTouchedDown) return;
  plane.justTouchedDown = false;
  const touch = plane.lastTouchdown;
  if (!touch) return;
  audio.thud(touch.hullDamage > 20);
  const objective = currentObjective();
  if (objective?.type === "land" && touch.fieldId === objective.field.id &&
      touch.grade !== "CRASH" && !plane.crashed) {
    let points = touch.points, headline = touch.grade + " LANDING";
    if (objective.field.id === "carrier") {
      const trap = carrierTrapQuality(plane);
      if (trap) { points += trap.points; headline = trap.grade; }
    }
    completeObjective(points, touch.grade === "SMOOTH" ? "bullseye" : "clean",
      headline, `${touch.label} · sink ${touch.sinkFpm} fpm at ${touch.speedKt} kt`);
  } else if (!plane.crashed) {
    const earned = awardPoints(state.score, Math.round(touch.points / 2), "graze", touch.grade);
    setFlash(`${touch.grade} TOUCHDOWN +${earned}`,
      `${touch.label} · throttle up to fly again`, PALETTE.teal);
  }
}

function updateFlight(dt) {
  const plane = state.plane;
  const gust = state.sortie.sky === "storm"
    ? Math.sin(state.time * 0.9) * 13 + Math.sin(state.time * 2.7) * 7 : 0;
  stepFlight(plane, input.axes(), dt, { gustKt: gust });
  state.elapsed += dt;
  state.traceTimer += dt;
  if (state.traceTimer > 0.5) {
    state.traceTimer = 0;
    state.trace.push({ altFt: plane.altFt, speedKt: plane.speedKt });
    if (state.trace.length > 420) state.trace.shift();
  }
  if (plane.stalled) {
    state.stallBuzzTimer -= dt;
    if (state.stallBuzzTimer <= 0) { audio.stallBuzzer(); state.stallBuzzTimer = 0.55; }
  }
  checkRingObjective();
  checkRescueObjective(dt);
  handleTouchdown();
  updateDrops(dt);
  audio.updateEngine(plane.throttle, plane.speedKt, !plane.crashed);
}

function displayRings() {
  if (state.sortie.kind === "free") {
    return { rings: ALL_RINGS, next: ALL_RINGS.findIndex(
      (r) => !state.freeRingsHit.has(r.globalIndex)) };
  }
  const ringObjectives = state.objectives.filter((o) => o.type === "ring");
  const all = ringObjectives.map((o) => o.ring);
  const objective = currentObjective();
  const nextAll = objective?.type === "ring" ? all.indexOf(objective.ring)
    : all.length;
  const from = Math.max(0, nextAll - 2);
  return { rings: all.slice(from, nextAll + 4), next: nextAll - from };
}

function render() {
  const W = canvas.width, H = canvas.height;
  if (state.mode === "menu") {
    drawMissionSelect(ctx, W, H, state.selected, state.medals, state.time);
  } else if (state.mode === "debrief") {
    drawDebrief(ctx, W, H, state.result, state.time);
  } else {
    const sky = skyFor(state.sortie.sky);
    const plane = state.plane;
    drawSky(ctx, W, H, plane, sky, state.time);
    drawOcean(ctx, W, H, plane, sky, state.time);
    drawIslands(ctx, W, H, plane, state.view, sky, state.time);
    drawRunwaysAndCarrier(ctx, W, H, plane, state.view, sky, state.time);
    const { rings, next } = displayRings();
    drawRings(ctx, W, H, plane, state.view, rings, next, state.time, sky);
    const objective = currentObjective();
    if (objective?.type === "drop") {
      drawDropTarget(ctx, W, H, plane, state.view, objective.target,
        dropAimPoint(plane, objective.target.altFt ?? 0), state.time, objective.dropKind);
    }
    if (objective?.type === "rescue") {
      drawRescueRaft(ctx, W, H, plane, state.view, objective.target, state.time);
    }
    drawFallingDrops(ctx, W, H, plane, state.view, state.drops);
    if (sky.storm) drawRain(ctx, W, H, state.time, 1);
    if (state.view === "chase") {
      drawChaseAircraft(ctx, W, H, plane, state.time, plane.stalled ? 1 : 0);
    } else {
      drawCockpit(ctx, W, H, plane, state.time);
    }
    drawHud(ctx, W, H, { ...state, objective });
    if (plane.crashed) drawCrashOverlay(ctx, W, H, plane);
    if (state.paused) drawPauseOverlay(ctx, W, H);
  }
  if (state.help) drawHelpOverlay(ctx, W, H);
}

function applyShotStaging() {
  const staged = stagedSetup(shotName);
  if (!staged) return false;
  if (staged.mode === "menu") {
    state.mode = "menu"; state.selected = staged.selected; state.medals = staged.medals;
  } else if (staged.mode === "debrief") {
    state.mode = "debrief"; state.result = staged.result;
  } else {
    startSortie(staged.sortie);
    state.view = staged.view;
    state.objectiveIndex = staged.objectiveIndex;
    state.elapsed = staged.elapsed;
    Object.assign(state.plane, staged.plane);
    Object.assign(state.score, staged.score);
    state.flash = staged.flash;
    state.trace = syntheticTrace();
  }
  state.time = 12.5;
  return true;
}

const stagedShot = shotName ? applyShotStaging() : false;
let lastTimestamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  if (!stagedShot) {
    state.time += dt;
    handleCommands(input.takeCommands());
    if (state.flash) { state.flash.ttl -= dt; if (state.flash.ttl <= 0) state.flash = null; }
    if (state.mode === "fly" && !state.paused && !state.help) updateFlight(dt);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void bearingTo;
