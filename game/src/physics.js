// The car model, shared by the player and the AI: one step of arcade physics.
// A car has a heading and a velocity vector. Grip bleeds the sideways part of
// the velocity away each step, so the car slides when the grip is low (handbrake,
// grass) and sticks when it is high. Walls stop the car, grass slows it, boost
// pads shove it forward. Nothing here knows about screens or input devices.
import { TRACK_WIDTH } from './config.js';

const WALL_MARGIN = 34;

/**
 * One fixed step. `car` holds x, y, heading, vx, vy, speed and the spec of its
 * model (topSpeed, accel, brake, grip, steer). `drive` is { throttle 0..1,
 * brake 0..1, steer -1..1, handbrake }. `track` is the built circuit.
 * Returns flags: { scraped, boosted, offTrack, drifting }.
 */
export function stepCar(car, drive, track, dt) {
  const spec = car.spec;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const forwardSpeed = car.vx * fx + car.vy * fy;
  const latX = car.vx - forwardSpeed * fx;
  const latY = car.vy - forwardSpeed * fy;

  // Steering bites less the faster the car goes, and not at all standing still.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 220);
  const steerRate = spec.steer * (1 - 0.45 * Math.min(1, Math.abs(forwardSpeed) / spec.topSpeed));
  car.heading += drive.steer * steerRate * speedFactor * dt * Math.sign(forwardSpeed || 1);

  // Engine and brakes work along the car's nose.
  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  if (drive.throttle > 0 && forwardSpeed < spec.topSpeed) {
    car.vx += nfx * spec.accel * drive.throttle * dt;
    car.vy += nfy * spec.accel * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    const decel = spec.brake * drive.brake;
    const ns = Math.hypot(car.vx, car.vy);
    if (ns > 0) {
      const drop = Math.min(ns, decel * dt);
      car.vx -= (car.vx / ns) * drop;
      car.vy -= (car.vy / ns) * drop;
    }
    // A stopped car reverses slowly, so a spin can be undone.
    if (Math.abs(forwardSpeed) < 12 && drive.brake > 0) {
      car.vx -= nfx * 140 * dt;
      car.vy -= nfy * 140 * dt;
    }
  }

  // Grip: the sideways velocity decays toward the heading. Handbrake (drift)
  // and grass both loosen it, which is what makes the tail step out.
  const near = track.nearest(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.trackS = near.s;
  car.trackDist = near.dist;
  car.offTrack = near.dist > track.halfWidth;
  let gripK = 7.5 * spec.grip;
  if (drive.handbrake) gripK = 2.1;
  if (car.offTrack) gripK *= 0.55;
  const keep = Math.exp(-gripK * dt);
  const fwd = car.vx * nfx + car.vy * nfy;
  const lx = car.vx - fwd * nfx;
  const ly = car.vy - fwd * nfy;
  car.vx = fwd * nfx + lx * keep;
  car.vy = fwd * nfy + ly * keep;

  // Drag and the off-track speed cap.
  const drag = car.offTrack ? 0.55 : 0.12;
  const damp = Math.exp(-drag * dt);
  car.vx *= damp;
  car.vy *= damp;
  const top = car.offTrack ? spec.topSpeed * 0.52 : spec.topSpeed;
  const sp = Math.hypot(car.vx, car.vy);
  if (sp > top) {
    car.vx *= top / sp;
    car.vy *= top / sp;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = drive.handbrake && car.speed > 240 && Math.abs(latX) + Math.abs(latY) > 60;

  // Boost pads: a shove forward when the car crosses one.
  let boosted = false;
  for (const pad of track.boosts) {
    const ds = Math.abs(((car.trackS - pad.s + track.length * 1.5) % track.length) - track.length * 0.5);
    if (ds < 46 && near.dist < track.halfWidth && car.boostCooldown <= 0) {
      car.vx += nfx * 260;
      car.vy += nfy * 260;
      car.boostCooldown = 1.2;
      boosted = true;
    }
  }
  if (car.boostCooldown > 0) car.boostCooldown -= dt;

  // The wall: beyond the verge the car is pushed back and scrubbed of speed.
  let scraped = false;
  const after = track.nearest(car.x, car.y, car.sampleIndex);
  car.sampleIndex = after.index;
  car.trackS = after.s;
  car.trackDist = after.dist;
  if (after.dist > track.halfWidth + WALL_MARGIN) {
    const over = after.dist - (track.halfWidth + WALL_MARGIN);
    const nx = (car.x - after.x) / after.dist;
    const ny = (car.y - after.y) / after.dist;
    car.x -= nx * over;
    car.y -= ny * over;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.vx *= 0.82;
    car.vy *= 0.82;
    car.speed = Math.hypot(car.vx, car.vy);
    scraped = true;
  }

  return { scraped, boosted, offTrack: car.offTrack, drifting: car.drifting };
}

/** Push two overlapping cars apart and trade a little speed between them. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d === 0 || d >= min) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -rel * 0.4;
    a.vx -= nx * imp;
    a.vy -= ny * imp;
    b.vx += nx * imp;
    b.vy += ny * imp;
  }
  return true;
}

/** A fresh car on the grid: placed behind the start line, nose to the road. */
export function placeCarOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const s = track.length - 46 - row * 58;
  const p = track.sampleAt(s);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  car.x = p.x + nx * side * 30;
  car.y = p.y + ny * side * 30;
  car.heading = p.heading;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sampleIndex = p.index;
  car.trackS = s;
  car.trackDist = 0;
  car.boostCooldown = 0;
  car.offTrack = false;
  car.drifting = false;
}
