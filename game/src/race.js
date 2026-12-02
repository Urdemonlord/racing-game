// The race itself: the grid, the countdown lights, laps, positions, timing and
// points. No drawing and no input here, just the rules. A car's total progress
// is laps * length + s; positions rank on it, so a car a lap down sits behind
// one that is not, and the finish order is the order cars cross the line.
import {
  BEST_LAP_POINTS, CARS, CLEAN_LAP_POINTS, DRIVERS, FINISH_POINTS,
  LAPS, OVERTAKE_POINTS,
} from './config.js';
import { createRival, rivalDrive } from './ai.js';
import { collideCars, placeCarOnGrid, stepCar } from './physics.js';

export const PHASE_MENU = 'menu';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3;

/** A car plus everything the race tracks about it. */
function makeEntry(driver, carSpec, slot) {
  const car = {
    spec: carSpec, x: 0, y: 0, heading: 0, vx: 0, vy: 0, speed: 0,
    sampleIndex: 0, trackS: 0, trackDist: 0, boostCooldown: 0,
    offTrack: false, drifting: false,
  };
  return {
    driver, car, slot,
    lap: 1,
    started: false,
    prevS: 0,
    totalProgress: 0,
    lapStart: 0,
    lapTimes: [],
    lastLap: 0,
    bestLap: 0,
    position: slot + 1,
    finished: false,
    finishTime: 0,
    finishPlace: 0,
    points: 0,
    overtakes: 0,
    cleanLaps: 0,
    scrapedThisLap: false,
    gapToLeader: 0,
  };
}

export function createRace(track, carIndex, random) {
  const playerSpec = CARS[carIndex];
  const entries = DRIVERS.map((driver, i) => {
    // Rivals drive the other two models in rotation; the player drives the pick.
    const spec = i === 0 ? playerSpec : CARS[(carIndex + i) % CARS.length];
    return makeEntry(driver, spec, i);
  });
  // The grid is slowest at the back: the player starts last, so every overtake
  // is earned and the field is ahead to chase.
  const gridOrder = [1, 2, 3, 4, 5, 0];
  const rivals = [];
  entries.forEach((entry) => {
    const slot = gridOrder.indexOf(entries.indexOf(entry));
    entry.slot = slot;
    entry.position = slot + 1;
    placeCarOnGrid(entry.car, track, slot);
    entry.prevS = entry.car.trackS;
    // Grid slots are progress too: the pole sitter starts ahead, the last car
    // behind, so the standings read the grid before anyone moves and no
    // phantom overtake is counted on the first update.
    entry.totalProgress = -slot * 58;
    if (entries.indexOf(entry) !== 0) rivals.push(createRival(entry.car, entry.driver, random));
  });
  rivals.forEach((rival, i) => {
    const entry = entries.find((e) => e.driver === rival.driver);
    rival.totalProgress = entry.totalProgress;
  });

  const race = {
    track,
    entries,
    rivals,
    player: entries[0],
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN_SECONDS,
    countdownShown: 3,
    time: 0,
    finishedCount: 0,
    bestLapOverall: 0,
    bestLapDriver: '',
    events: [],
  };

  // Standings and gaps from the grid, before the lights go out.
  updatePositions();

  function lapTime(entry) {
    return race.time - entry.lapStart;
  }

  function crossLine(entry) {
    // A lap counts only when the car has covered most of the circuit first.
    if (entry.prevS < track.length * 0.7) return;
    const t = lapTime(entry);
    entry.lapTimes.push(t);
    entry.lastLap = t;
    if (entry.bestLap === 0 || t < entry.bestLap) entry.bestLap = t;
    if (race.bestLapOverall === 0 || t < race.bestLapOverall) {
      race.bestLapOverall = t;
      race.bestLapDriver = entry.driver.name;
    }
    if (!entry.scrapedThisLap) {
      entry.cleanLaps += 1;
      entry.points += CLEAN_LAP_POINTS;
    }
    entry.scrapedThisLap = false;
    if (entry.lap >= LAPS) {
      entry.finished = true;
      entry.finishTime = race.time;
      race.finishedCount += 1;
      entry.finishPlace = race.finishedCount;
      entry.points += FINISH_POINTS[entry.finishPlace - 1] ?? 8;
      if (entry.finishPlace === 1) race.events.push({ type: 'win', entry });
      race.events.push({ type: 'finish', entry });
    } else {
      entry.lap += 1;
      entry.lapStart = race.time;
      race.events.push({ type: 'lap', entry });
    }
  }

  function updatePositions() {
    const order = [...entries].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.totalProgress - a.totalProgress;
    });
    order.forEach((entry, i) => {
      const next = i + 1;
      if (next < entry.position) {
        entry.overtakes += entry.position - next;
        entry.points += OVERTAKE_POINTS * (entry.position - next);
        if (entry === race.player) race.events.push({ type: 'overtake', entry });
      }
      entry.position = next;
    });
    const leader = order[0];
    entries.forEach((entry) => {
      entry.gapToLeader = entry === leader ? 0 : (leader.totalProgress - entry.totalProgress) / 100;
    });
  }

  /** One fixed step. `drive` is the player's input; rivals drive themselves. */
  function step(dt, drive) {
    race.events.length = 0;
    if (race.phase === PHASE_COUNTDOWN) {
      race.countdown -= dt;
      race.countdownShown = Math.max(0, Math.ceil(race.countdown));
      if (race.countdown <= 0) {
        race.phase = PHASE_RACING;
        race.time = 0;
        entries.forEach((entry) => { entry.lapStart = 0; });
        race.events.push({ type: 'go' });
      }
      return race.events;
    }
    if (race.phase !== PHASE_RACING) return race.events;
    race.time += dt;

    // The player.
    const playerFlags = stepCar(race.player.car, drive, track, dt);
    if (playerFlags.scraped) {
      race.player.scrapedThisLap = true;
      race.events.push({ type: 'scrape', entry: race.player });
    }
    if (playerFlags.boosted) race.events.push({ type: 'boost', entry: race.player });
    if (playerFlags.drifting) race.events.push({ type: 'drift', entry: race.player });

    // The rivals.
    for (const rival of rivals) {
      const entry = entries.find((e) => e.driver === rival.driver);
      rival.totalProgress = entry.totalProgress;
      const rd = rivalDrive(rival, track, race.player.totalProgress, dt);
      const flags = stepCar(rival.car, rd, track, dt);
      if (flags.scraped) entry.scrapedThisLap = true;
    }

    // Car-to-car contact.
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        collideCars(entries[i].car, entries[j].car);
      }
    }

    // Progress, laps, finish.
    for (const entry of entries) {
      const car = entry.car;
      const s = car.trackS;
      const prevBefore = entry.prevS;
      if (prevBefore > track.length * 0.7 && s < track.length * 0.3) {
        if (!entry.started) {
          // First crossing is the race start, not a completed lap.
          entry.started = true;
          entry.lapStart = race.time;
        } else crossLine(entry);
      }
      entry.prevS = s;
      // Continuous progress: the wrapped delta, so crossing the start line
      // never makes the total jump.
      let ds = s - prevBefore;
      if (ds > track.length / 2) ds -= track.length;
      if (ds < -track.length / 2) ds += track.length;
      entry.totalProgress += ds;
    }
    updatePositions();

    if (race.player.finished && race.finishedCount === entries.length) {
      race.phase = PHASE_FINISHED;
      awardBestLap();
      race.events.push({ type: 'allFinished' });
    } else if (race.player.finished && race.time > race.player.finishTime + 25) {
      // The player is home; stragglers get their places and the race ends.
      entries.filter((e) => !e.finished).forEach((e) => {
        e.finished = true;
        e.finishTime = race.time;
        race.finishedCount += 1;
        e.finishPlace = race.finishedCount;
        e.points += FINISH_POINTS[e.finishPlace - 1] ?? 8;
      });
      updatePositions();
      race.phase = PHASE_FINISHED;
      awardBestLap();
      race.events.push({ type: 'allFinished' });
    }
    return race.events;
  }

  function awardBestLap() {
    const best = entries.filter((e) => e.bestLap > 0).sort((a, b) => a.bestLap - b.bestLap)[0];
    if (best) {
      best.points += BEST_LAP_POINTS;
      best.bestLapAward = true;
    }
  }

  /** Final standings, best first, for the results screen. */
  function standings() {
    return [...entries].sort((a, b) => (a.finishPlace || 99) - (b.finishPlace || 99) || b.totalProgress - a.totalProgress);
  }

  return { race, step, standings };
}
