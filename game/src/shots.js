// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays
// the real race forward from a fresh grid with a seeded autopilot driving the
// player, so the frame is what a real race looks like and the same seed always
// gives the same frame. No scene is posed by hand: the cars, the gaps and the
// skid marks all come out of the simulation.
import { STEP } from './config.js';
import { createRival, rivalDrive } from './ai.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_RESULTS } from './render.js';

/** Steer the player's car the way a rival would: at the road ahead, braking early. */
function autopilotDrive(rival, track) {
  return rivalDrive(rival, track, rival.totalProgress, STEP);
}

/**
 * Stage the named scene. `api` is what createRace returns ({ race, step,
 * standings }); `renderer` feeds the skid marks of the drift scene. Returns
 * the screen to draw over the staged race.
 */
export function stageShot(name, api, renderer) {
  const race = api.race;
  const track = race.track;
  const playerRival = createRival(race.player.car, race.player.driver, () => 0.5);
  playerRival.skill = 1.0;
  playerRival.lane = 0;

  function runRace(steps, until) {
    for (let i = 0; i < steps; i += 1) {
      playerRival.totalProgress = race.player.totalProgress;
      api.step(STEP, autopilotDrive(playerRival, track));
      if (until && until(race)) break;
    }
  }

  if (name === 'start') {
    // The grid, lights on, nobody moving yet: the start that feels like a start.
    race.phase = PHASE_COUNTDOWN;
    race.countdown = 3;
    race.countdownShown = 3;
    return { screen: SCREEN_COUNTDOWN };
  }

  if (name === 'drift') {
    // Drive the real race to the sharpest hairpin, then handbrake through it:
    // the drift, the slide and the skid marks are simulated, on the road,
    // with the pack around, not posed.
    let hairpinS = 0;
    let hairpinTurn = 0;
    for (let frac = 0; frac < 1; frac += 0.02) {
      const s = frac * track.length;
      const turn = track.curvatureAhead(s, 130);
      if (turn > hairpinTurn) {
        hairpinTurn = turn;
        hairpinS = s;
      }
    }
    const approach = track.length + hairpinS - 320;
    runRace(60 * 150, (r) => {
      const p = r.player;
      return p.started && p.totalProgress > approach;
    });
    // Fifty steps of handbrake through the hairpin, laying rubber.
    let prevL = null;
    let prevR = null;
    for (let i = 0; i < 50; i += 1) {
      const drive = autopilotDrive(playerRival, track);
      drive.handbrake = true;
      drive.throttle = 1;
      api.step(STEP, drive);
      const car = race.player.car;
      const bx = Math.cos(car.heading);
      const by = Math.sin(car.heading);
      const px = -Math.sin(car.heading);
      const py = Math.cos(car.heading);
      const lx = car.x - bx * 14 + px * 10;
      const ly = car.y - by * 14 + py * 10;
      const rx = car.x - bx * 14 - px * 10;
      const ry = car.y - by * 14 - py * 10;
      if (prevL && car.drifting) {
        renderer.addSkid(prevL.x, prevL.y, lx, ly);
        renderer.addSkid(prevR.x, prevR.y, rx, ry);
      }
      prevL = { x: lx, y: ly };
      prevR = { x: rx, y: ry };
    }
    renderer.burst(race.player.car.x, race.player.car.y, '#c9c2b2', 14, 160);
    return { screen: SCREEN_RACING };
  }

  if (name === 'finish') {
    // A whole race, autopilot against the field, to the results table.
    runRace(60 * 600, (r) => r.phase === PHASE_FINISHED);
    return { screen: SCREEN_RESULTS };
  }

  // The cover: mid-race, lap 2, the player in the pack at speed.
  runRace(60 * 150, (r) => {
    const p = r.player;
    return p.lap >= 2 && p.started && p.totalProgress > track.length * 1.45 && p.car.speed > 380;
  });
  return { screen: SCREEN_RACING };
}
