// The rival drivers: each one steers at a point up the road, brakes for the
// corner it can see coming, and holds its own line. Skill sets the target speed
// and how early it brakes; a rubber band keeps the field close, so a race stays
// a race instead of a procession.
import { range } from './random.js';

/**
 * One rival's drive input for this step. `rival` holds the car plus its skill,
 * wobble seed and racing line offset. `playerProgress` is the player's total
 * progress, for the rubber band.
 */
export function rivalDrive(rival, track, playerProgress, dt) {
  const car = rival.car;
  const spec = car.spec;
  const lookAhead = 90 + car.speed * 0.42;
  const target = track.sampleAt(car.trackS + lookAhead);
  // Each rival holds its own line across the road, wandering a little.
  rival.wobble += dt;
  const lane = rival.lane + Math.sin(rival.wobble * 0.9 + rival.phase) * 14;
  const nx = -Math.sin(target.heading);
  const ny = Math.cos(target.heading);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake early for corners: the sharper the turn ahead, the slower the entry.
  // A corner rewards braking early; rivals that brake late overshoot and lose.
  const turnNear = track.curvatureAhead(car.trackS, 130);
  const turnFar = track.curvatureAhead(car.trackS, 320);
  const turn = Math.max(turnNear * 0.7, turnFar);
  const cornerSpeed = spec.topSpeed * (1 - Math.min(0.62, turn * 0.55)) * rival.skill;
  let targetSpeed = Math.min(spec.topSpeed * rival.skill, cornerSpeed + 60);
  // Rubber band: a rival far behind the player finds a little extra pace, one
  // far ahead eases off, so the field stays within a few seconds all race.
  const gap = playerProgress - rival.totalProgress;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.94;

  const drive = { throttle: 0, brake: 0, steer, handbrake: false };
  if (car.speed < targetSpeed) drive.throttle = 1;
  else if (car.speed > targetSpeed + 40) drive.brake = 0.8;
  // A rival that has spun onto the grass creeps back to the road.
  if (car.offTrack && car.speed < 120) drive.throttle = 1;
  return drive;
}

/** Fresh rival state for a driver: its line, wobble and rubber-band memory. */
export function createRival(car, driver, random) {
  return {
    car,
    driver,
    skill: driver.skill,
    lane: range(random, -34, 34),
    phase: random() * Math.PI * 2,
    wobble: random() * 10,
    totalProgress: 0,
  };
}
