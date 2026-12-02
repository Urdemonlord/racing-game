// Drawing only: the night harbour circuit and the six cars, pixels out. The
// camera follows the player; the world is drawn in world pixels and the view
// transform scales it to the canvas. Skid marks, dust and sparks live here as
// short-lived effects, fed by the loop. Nothing here steps the race.
import { FONT, PALETTE, TRACK_WIDTH } from './config.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const ZOOM = 0.92;
const MINIMAP = { width: 196, height: 132, margin: 14 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, width: 0, height: 0 };
  const skids = [];
  const particles = [];
  let scenery = null;

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight ?? '');
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    view.width = rect.width;
    view.height = rect.height;
    view.ratio = ratio;
    view.scale = ratio * ZOOM;
  }

  /** Scatter buildings, trees and stalls once per track, clear of the road. */
  function buildScenery(track, random) {
    const buildings = [];
    const trees = [];
    const stalls = [];
    for (let i = 0; i < 260; i += 1) {
      const x = random() * track.world.width;
      const y = random() * track.world.height;
      const near = track.nearest(x, y, 0);
      if (near.dist < track.halfWidth + 90) continue;
      if (x < 420 && track.def.id === 'pelabuhan') continue; // the harbour water
      const roll = random();
      if (roll < 0.45) buildings.push({ x, y, w: 46 + random() * 90, h: 40 + random() * 70, tone: random() });
      else if (roll < 0.8) trees.push({ x, y, r: 12 + random() * 14 });
      else stalls.push({ x, y, w: 30 + random() * 26, h: 22 + random() * 18, tone: random() });
    }
    return { buildings, trees, stalls };
  }

  function traceCentreline(track) {
    context.beginPath();
    const pts = track.samples;
    context.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i][0], pts[i][1]);
    context.closePath();
  }

  function drawGround(track) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, track.world.width, track.world.height);
    // The harbour water along the west edge, with a slow wave shimmer.
    context.fillStyle = PALETTE.water;
    context.fillRect(0, 0, 420, track.world.height);
    context.fillStyle = PALETTE.waterDeep;
    for (let y = 40; y < track.world.height; y += 130) {
      context.fillRect(24, y, 300, 10);
      context.fillRect(90, y + 60, 220, 8);
    }
    // Sand verge where the town meets the water.
    context.fillStyle = PALETTE.sand;
    context.fillRect(400, 0, 26, track.world.height);
    for (const b of scenery.buildings) {
      context.fillStyle = b.tone < 0.5 ? '#232838' : '#2b3044';
      context.fillRect(b.x, b.y, b.w, b.h);
      context.fillStyle = '#f2c94c22';
      context.fillRect(b.x + 6, b.y + 6, b.w - 12, 8);
    }
    for (const s of scenery.stalls) {
      context.fillStyle = s.tone < 0.5 ? '#7c3f21' : '#215c46';
      context.fillRect(s.x, s.y, s.w, s.h);
      context.fillStyle = '#ffd23f';
      context.fillRect(s.x, s.y, s.w, 5);
    }
    for (const t of scenery.trees) {
      context.fillStyle = '#1d4a2c';
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2a6b3d';
      context.beginPath();
      context.arc(t.x - 3, t.y - 3, t.r * 0.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrackSurface(track) {
    // Verge, then asphalt, then the dashed centre line.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    traceCentreline(track);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK_WIDTH + 14;
    context.stroke();
    traceCentreline(track);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_WIDTH;
    context.stroke();
    traceCentreline(track);
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 4;
    context.setLineDash([26, 30]);
    context.stroke();
    context.setLineDash([]);
    // Red/white curbs where the road turns hard.
    const pts = track.samples;
    for (let i = 0; i < pts.length; i += 6) {
      const h0 = Math.atan2(pts[(i + 1) % pts.length][1] - pts[i][1], pts[(i + 1) % pts.length][0] - pts[i][0]);
      const h1 = Math.atan2(pts[(i + 7) % pts.length][1] - pts[(i + 6) % pts.length][1], pts[(i + 7) % pts.length][0] - pts[(i + 6) % pts.length][0]);
      let dh = h1 - h0;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      if (Math.abs(dh) < 0.09) continue;
      const side = dh > 0 ? 1 : -1;
      const nx = -Math.sin(h0) * side;
      const ny = Math.cos(h0) * side;
      const ex = pts[i][0] + nx * (TRACK_WIDTH / 2 + 3);
      const ey = pts[i][1] + ny * (TRACK_WIDTH / 2 + 3);
      context.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(ex - Math.cos(h0) * 14, ey - Math.sin(h0) * 14);
      context.lineTo(ex + Math.cos(h0) * 14, ey + Math.sin(h0) * 14);
      context.stroke();
    }
    // The start/finish line: a checker band across the road at s = 0.
    const start = track.sampleAt(0);
    const nx = -Math.sin(start.heading);
    const ny = Math.cos(start.heading);
    const fx = Math.cos(start.heading);
    const fy = Math.sin(start.heading);
    const cols = 8;
    const rows = 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#f2f0e8' : '#151515';
        const cx = start.x - fx * 8 + fx * r * 8 + nx * (-TRACK_WIDTH / 2 + (c + 0.5) * (TRACK_WIDTH / cols));
        const cy = start.y - fy * 8 + fy * r * 8 + ny * (-TRACK_WIDTH / 2 + (c + 0.5) * (TRACK_WIDTH / cols));
        context.save();
        context.translate(cx, cy);
        context.rotate(start.heading);
        context.fillRect(-8, -TRACK_WIDTH / cols / 2, 8, TRACK_WIDTH / cols);
        context.restore();
      }
    }
    // Boost pads: cyan chevrons on the straights.
    for (const pad of track.boosts) {
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.heading);
      context.fillStyle = PALETTE.boost;
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(-14 + k * 16, -26);
        context.lineTo(2 + k * 16, 0);
        context.lineTo(-14 + k * 16, 26);
        context.lineTo(-2 + k * 16, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    // Named places: a grandstand crowd, market stalls, the harbour boats.
    for (const mark of track.landmarks) {
      context.save();
      context.translate(mark.x, mark.y);
      context.rotate(mark.heading);
      if (mark.kind === 'grandstand') {
        context.fillStyle = '#3a3f55';
        context.fillRect(-70, TRACK_WIDTH / 2 + 18, 140, 44);
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 12; c += 1) {
            context.fillStyle = ['#ff8fb2', '#ffd23f', '#7ee081', '#9ad1ff', '#c99aff'][(r * 12 + c) % 5];
            context.beginPath();
            context.arc(-62 + c * 11, TRACK_WIDTH / 2 + 28 + r * 12, 3.5, 0, Math.PI * 2);
            context.fill();
          }
        }
      } else if (mark.kind === 'market') {
        for (let k = -2; k <= 2; k += 1) {
          context.fillStyle = k % 2 === 0 ? '#8a4b2a' : '#2a6b52';
          context.fillRect(k * 34 - 12, TRACK_WIDTH / 2 + 16, 26, 20);
          context.fillStyle = '#ffd23f';
          context.fillRect(k * 34 - 12, TRACK_WIDTH / 2 + 16, 26, 4);
        }
      } else if (mark.kind === 'harbour') {
        context.fillStyle = '#d8d2c4';
        context.beginPath();
        context.moveTo(-40, TRACK_WIDTH / 2 + 30);
        context.lineTo(40, TRACK_WIDTH / 2 + 30);
        context.lineTo(26, TRACK_WIDTH / 2 + 52);
        context.lineTo(-26, TRACK_WIDTH / 2 + 52);
        context.closePath();
        context.fill();
        context.fillStyle = '#e5534b';
        context.fillRect(-6, TRACK_WIDTH / 2 + 6, 12, 24);
      }
      context.restore();
      text(mark.label, mark.x, mark.y - TRACK_WIDTH / 2 - 14, 15, PALETTE.muted, 'center', '600 ');
    }
  }

  function drawSkidsAndParticles(dt) {
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      const s = skids[i];
      s.life -= dt * 0.25;
      if (s.life <= 0) {
        skids.splice(i, 1);
        continue;
      }
      context.strokeStyle = `rgba(12, 12, 16, ${0.55 * s.life})`;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(s.x1, s.y1);
      context.lineTo(s.x2, s.y2);
      context.stroke();
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      context.fillStyle = p.color;
      context.globalAlpha = Math.max(0, p.life / p.max);
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
  }

  function drawCar(entry, isPlayer) {
    const car = entry.car;
    const spec = car.spec;
    const L = spec.length;
    const W = spec.width;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.heading);
    // Headlight cone: the night race reads in the beam ahead.
    const beam = context.createRadialGradient(0, 0, 10, L * 0.5, 0, 190);
    beam.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
    beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(L * 0.4, -W * 0.4);
    context.lineTo(L * 0.5 + 190, -46);
    context.lineTo(L * 0.5 + 190, 46);
    context.lineTo(L * 0.4, W * 0.4);
    context.closePath();
    context.fill();
    // Shadow and wheels.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fillRect(-L / 2 + 2, -W / 2 + 2, L, W);
    context.fillStyle = '#101010';
    const wheelW = 9;
    const wheelH = 5;
    context.fillRect(-L / 2 + 4, -W / 2 - 2, wheelW, wheelH);
    context.fillRect(-L / 2 + 4, W / 2 - 3, wheelW, wheelH);
    context.fillRect(L / 2 - 13, -W / 2 - 2, wheelW, wheelH);
    context.fillRect(L / 2 - 13, W / 2 - 3, wheelW, wheelH);
    // Body: a different silhouette per model, told apart at a glance.
    context.fillStyle = spec.color;
    context.beginPath();
    if (spec.shape === 'hatch') {
      context.moveTo(-L / 2, -W / 2 + 4);
      context.lineTo(L / 2 - 8, -W / 2);
      context.quadraticCurveTo(L / 2 + 2, 0, L / 2 - 8, W / 2);
      context.lineTo(-L / 2, W / 2 - 4);
      context.quadraticCurveTo(-L / 2 - 4, 0, -L / 2, -W / 2 + 4);
    } else if (spec.shape === 'coupe') {
      context.moveTo(-L / 2, -W / 2 + 3);
      context.lineTo(-L * 0.1, -W / 2);
      context.lineTo(L / 2 - 4, -W * 0.32);
      context.lineTo(L / 2 + 2, 0);
      context.lineTo(L / 2 - 4, W * 0.32);
      context.lineTo(-L * 0.1, W / 2);
      context.lineTo(-L / 2, W / 2 - 3);
      context.closePath();
    } else {
      // muscle: long nose, wide tail, big spoiler.
      context.moveTo(-L / 2, -W / 2 + 2);
      context.lineTo(L / 2 - 6, -W / 2);
      context.lineTo(L / 2 + 3, -W * 0.3);
      context.lineTo(L / 2 + 3, W * 0.3);
      context.lineTo(L / 2 - 6, W / 2);
      context.lineTo(-L / 2, W / 2 - 2);
      context.closePath();
    }
    context.fill();
    // Windshield, roof and number roundel.
    context.fillStyle = 'rgba(16, 20, 32, 0.85)';
    context.fillRect(-L * 0.05, -W / 2 + 3, L * 0.22, W - 6);
    context.fillStyle = spec.dark;
    context.fillRect(-L * 0.32, -W / 2 + 4, L * 0.2, W - 8);
    if (spec.shape === 'muscle') {
      context.fillStyle = '#151515';
      context.fillRect(-L / 2 - 2, -W / 2 - 1, 5, W + 2);
    }
    context.fillStyle = '#f2f0e8';
    context.beginPath();
    context.arc(-L * 0.22, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#151515';
    context.font = `700 8px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(entry.slot + 1), -L * 0.22, 3);
    if (isPlayer) {
      context.strokeStyle = PALETTE.playerTag;
      context.lineWidth = 2.5;
      context.stroke();
    }
    context.restore();
    if (isPlayer) {
      text('YOU', car.x, car.y - W - 12, 13, PALETTE.playerTag, 'center', '700 ');
    }
  }

  function drawMinimap(race, track) {
    const scale = Math.min(MINIMAP.width / track.world.width, MINIMAP.height / track.world.height);
    const ox = view.width - MINIMAP.width - MINIMAP.margin;
    const oy = MINIMAP.margin;
    context.save();
    context.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    context.fillStyle = 'rgba(11, 14, 26, 0.88)';
    context.fillRect(ox - 6, oy - 6, MINIMAP.width + 12, MINIMAP.height + 12);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(ox - 6, oy - 6, MINIMAP.width + 12, MINIMAP.height + 12);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 5;
    context.beginPath();
    track.samples.forEach((p, i) => {
      const x = ox + p[0] * scale;
      const y = oy + p[1] * scale;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.stroke();
    for (const entry of race.entries) {
      context.fillStyle = entry === race.player ? PALETTE.playerTag : entry.driver.color;
      context.beginPath();
      context.arc(ox + entry.car.x * scale, oy + entry.car.y * scale, entry === race.player ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawSpeedLines(player) {
    if (player.car.speed < 560) return;
    const strength = Math.min(1, (player.car.speed - 560) / 240);
    context.save();
    context.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    context.strokeStyle = `rgba(238, 241, 245, ${0.35 * strength})`;
    context.lineWidth = 2;
    const cx = view.width / 2;
    const cy = view.height / 2;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + player.car.heading;
      const r0 = 260 + ((i * 67) % 120);
      const r1 = r0 + 60 + strength * 60;
      context.beginPath();
      context.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      context.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      context.stroke();
    }
    context.restore();
  }

  function drawCountdownLights(countdownShown) {
    context.save();
    context.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    const cx = view.width / 2;
    const cy = 92;
    context.fillStyle = 'rgba(11, 14, 26, 0.85)';
    context.fillRect(cx - 150, cy - 34, 300, 68);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(cx - 150, cy - 34, 300, 68);
    for (let i = 0; i < 3; i += 1) {
      const lit = countdownShown <= 3 - i && countdownShown > 0;
      context.fillStyle = lit ? '#ff3b30' : '#3a2a2a';
      context.beginPath();
      context.arc(cx - 90 + i * 90, cy, 22, 0, Math.PI * 2);
      context.fill();
    }
    if (countdownShown === 0) {
      text('GO!', cx, cy + 110, 72, '#37e0c8', 'center', '800 ');
    } else {
      text(String(countdownShown), cx, cy + 110, 72, PALETTE.text, 'center', '800 ');
    }
    context.restore();
  }

  /** Paint one frame of the race. `screen` is one of the SCREEN_* constants. */
  function draw(race, screen, dt) {
    const track = race.track;
    if (scenery === null || scenery.track !== track) {
      scenery = { track, ...(buildScenery(track, mulberry(7))) };
    }
    const player = race.player.car;
    // Camera: centred on the player, clamped to the world.
    const vw = view.width / ZOOM;
    const vh = view.height / ZOOM;
    const camX = Math.max(vw / 2 - 60, Math.min(track.world.width - vw / 2 + 60, player.x));
    const camY = Math.max(vh / 2 - 60, Math.min(track.world.height - vh / 2 + 60, player.y));
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.width / 2 * (canvas.width / view.width) - camX * view.scale, view.height / 2 * (canvas.height / view.height) - camY * view.scale);
    drawGround(track);
    drawTrackSurface(track);
    drawSkidsAndParticles(dt);
    // The field, slowest car first so the leaders paint on top.
    const order = [...race.entries].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const entry of order) drawCar(entry, entry === race.player);
    drawSpeedLines(race.player);
    drawMinimap(race, track);
    if (screen === SCREEN_COUNTDOWN) drawCountdownLights(race.countdownShown);
    if (screen === SCREEN_PAUSED) {
      context.save();
      context.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
      context.fillStyle = 'rgba(11, 14, 26, 0.72)';
      context.fillRect(0, 0, view.width, view.height);
      text('Paused', view.width / 2, view.height / 2 - 10, 54, PALETTE.text, 'center', '800 ');
      text('Press P or click Resume to keep racing', view.width / 2, view.height / 2 + 34, 20, PALETTE.muted, 'center');
      context.restore();
    }
  }

  /** Deterministic scenery random: the same track always grows the same town. */
  function mulberry(seed) {
    let a = seed | 0;
    return function random() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function addSkid(x1, y1, x2, y2) {
    skids.push({ x1, y1, x2, y2, life: 1 });
    if (skids.length > 400) skids.splice(0, skids.length - 400);
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, max: 0.9, color, size: 2 + Math.random() * 3 });
    }
    if (particles.length > 300) particles.splice(0, particles.length - 300);
  }

  function clearEffects() {
    skids.length = 0;
    particles.length = 0;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, addSkid, burst, clearEffects, resize };
}
