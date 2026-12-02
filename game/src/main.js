// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between menu, countdown, racing, paused
// and results. ?seed=N fixes the race; ?shot=start|race|drift|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, CARS, LAPS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './race.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_MENU, SCREEN_PAUSED, SCREEN_RACING, SCREEN_RESULTS } from './render.js';
import { createHud } from './hud.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const trackParam = Number.parseInt(params.get('track') ?? '', 10);
const carParam = Number.parseInt(params.get('car') ?? '', 10);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const hud = createHud(document);
const renderer = createRenderer(canvas);
const audio = createAudio();

let trackIndex = Number.isInteger(trackParam) && TRACKS[trackParam] ? trackParam : 0;
let carIndex = Number.isInteger(carParam) && CARS[carParam] ? carParam : 1;
let track = buildTrack(TRACKS[trackIndex]);
let api = createRace(track, carIndex, createRandom(seed));
let screen = SCREEN_MENU;
let goFlash = 0;
let best = readBest();

hud.buildPickers(CARS, TRACKS, (i) => {
  carIndex = i;
  hud.markPicked(carIndex, trackIndex);
  rebuildRace();
}, (i) => {
  trackIndex = i;
  hud.markPicked(carIndex, trackIndex);
  rebuildRace();
});
hud.markPicked(carIndex, trackIndex);
hud.setRaceInfo(TRACKS[trackIndex]);
document.getElementById('start-race').addEventListener('click', () => startRace());
document.getElementById('resume-race').addEventListener('click', () => {
  if (screen === SCREEN_RACING) {
    screen = SCREEN_PAUSED;
    announce('Paused.');
  } else if (screen === SCREEN_PAUSED) resumeRace();
});
document.getElementById('race-again').addEventListener('click', () => startRace());
document.getElementById('change-car').addEventListener('click', () => showMenu());
document.getElementById('best-line').textContent = bestLine();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best lasts this visit only.
  }
}

function bestLine() {
  if (!best) return 'No race yet. Your best finish will live here.';
  return `Best: P${best.place} · ${best.points} PTS on ${best.track} · Best lap ${best.bestLap}`;
}

function rebuildRace() {
  track = buildTrack(TRACKS[trackIndex]);
  api = createRace(track, carIndex, createRandom(seed));
  hud.setRaceInfo(TRACKS[trackIndex]);
  renderer.clearEffects();
}

function announce(message) {
  statusEl.textContent = message;
  hud.setMessage(message);
}

function showMenu() {
  rebuildRace();
  screen = SCREEN_MENU;
  hud.showResults(false);
  hud.showMenu(true);
  document.getElementById('best-line').textContent = bestLine();
  announce('Senja GP. Pick a car and a circuit, then start the race.');
}

function startRace() {
  audio.unlock();
  rebuildRace();
  screen = SCREEN_COUNTDOWN;
  hud.showMenu(false);
  hud.showResults(false);
  audio.countdown();
  announce('Lights out in three seconds. Good luck.');
}

function resumeRace() {
  screen = SCREEN_RACING;
  announce('Racing.');
}

function finishRace() {
  screen = SCREEN_RESULTS;
  const player = api.race.player;
  hud.showResultsTable(api.race, api.standings());
  audio.finish();
  const record = { place: player.finishPlace, points: player.points, track: TRACKS[trackIndex].name, bestLap: hud.fmtTime(player.bestLap) };
  if (!best || player.points > best.points) {
    best = record;
    saveBest(best);
  }
  announce(`Finished P${player.finishPlace}. ${player.points} points.`);
}

/** Rear-wheel skid marks while the player drifts, sparks on a wall scrape. */
let prevRearL = null;
let prevRearR = null;
function trackEffects(events) {
  const car = api.race.player.car;
  const bx = Math.cos(car.heading);
  const by = Math.sin(car.heading);
  const px = -Math.sin(car.heading);
  const py = Math.cos(car.heading);
  const lx = car.x - bx * 14 + px * 10;
  const ly = car.y - by * 14 + py * 10;
  const rx = car.x - bx * 14 - px * 10;
  const ry = car.y - by * 14 - py * 10;
  if (car.drifting && prevRearL) {
    renderer.addSkid(prevRearL.x, prevRearL.y, lx, ly);
    renderer.addSkid(prevRearR.x, prevRearR.y, rx, ry);
  }
  prevRearL = { x: lx, y: ly };
  prevRearR = { x: rx, y: ry };
  for (const event of events) {
    if (event.type === 'scrape') renderer.burst(car.x, car.y, '#ffb03a', 10, 200);
    else if (event.type === 'boost') renderer.burst(car.x, car.y, '#37e0c8', 12, 220);
    else if (event.type === 'overtake') announce(`Overtake! P${api.race.player.position}. +${2} points.`);
    else if (event.type === 'lap') announce(`Lap ${api.race.player.lap} of ${LAPS}. Last ${hud.fmtTime(api.race.player.lastLap)}.`);
    else if (event.type === 'finish' && event.entry === api.race.player) announce(`Finished P${api.race.player.finishPlace}!`);
    else if (event.type === 'go') goFlash = 0.7;
  }
  if (car.offTrack && car.speed > 120 && Math.random() < 0.5) {
    renderer.burst(car.x, car.y, '#8a7a5a', 2, 90);
  }
  audio.engine(Math.min(1, car.speed / api.race.player.car.spec.topSpeed), screen === SCREEN_RACING);
  audio.skid(car.drifting && screen === SCREEN_RACING);
}

function runShot(name) {
  hud.showMenu(false);
  hud.showResults(false);
  const scene = stageShot(name, api, renderer);
  screen = scene.screen;
  if (screen === SCREEN_RESULTS) hud.showResultsTable(api.race, api.standings());
  hud.updateHud(api.race, screen);
  hud.updateStandings(api.race);
  let painted = 0;
  function paint() {
    renderer.draw(api.race, screen, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  showMenu();

  function step() {
    const race = api.race;
    if (race.phase === PHASE_COUNTDOWN) {
      const events = api.step(STEP, input.drive());
      trackEffects(events);
      if (race.phase === PHASE_RACING) screen = SCREEN_RACING;
      return;
    }
    if (race.phase !== PHASE_RACING) return;
    const events = api.step(STEP, input.drive());
    trackEffects(events);
    if (race.phase === PHASE_FINISHED) finishRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_MENU) startRace();
      else if (screen === SCREEN_RESULTS) startRace();
      else if (screen === SCREEN_PAUSED) resumeRace();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACING) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) resumeRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtFrame = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dtFrame;
    if (goFlash > 0) goFlash -= dtFrame;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const drawScreen = goFlash > 0 ? SCREEN_COUNTDOWN : screen;
    renderer.draw(api.race, drawScreen, STEP);
    hud.updateHud(api.race, screen);
    hud.updateStandings(api.race);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACING) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Senja GP. Pick a car and a circuit, then start the race.');
  requestAnimationFrame(frame);
}

// A handle for headless playtests: the race and the screen, live.
window.__senja = {
  get race() { return api.race; },
  get screen() { return screen; },
  get trackIndex() { return trackIndex; },
  get carIndex() { return carIndex; },
  startRace,
  showMenu,
};

if (shot) runShot(shot);
else runGame();
