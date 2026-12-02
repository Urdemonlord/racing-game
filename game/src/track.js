// The circuit: a closed Catmull-Rom spline through the track's control points,
// sampled into a centreline polyline. Every lookup is by arc length `s` (pixels
// along the line) so laps, positions and AI targets all share one measure.
// Cars keep their last sample index and search locally, which keeps the
// nearest-point lookup cheap at 60 steps a second.
import { TRACK_WIDTH, WORLD } from './config.js';

/** Samples per spline segment: enough that the polyline reads as a smooth road. */
const SAMPLES_PER_SEGMENT = 24;
/** How far ahead/behind a car searches from its last sample. */
const LOCAL_SEARCH = 28;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Arc-length table: s[i] is the distance along the line to samples[i].
  const count = samples.length;
  const s = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % count];
    s[i] = s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = s[count];
  // Heading (tangent angle) per sample, and curvature ahead for braking.
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  const halfWidth = TRACK_WIDTH / 2;

  function wrapS(value) {
    let v = value % length;
    if (v < 0) v += length;
    return v;
  }

  function sampleAt(dist) {
    const d = wrapS(dist);
    // Binary search on the arc-length table.
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = lo % count;
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const seg = s[i + 1] - s[i] || 1;
    const t = Math.min(1, Math.max(0, (d - s[i]) / seg));
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, index: i, heading: heading[i] };
  }

  function dist2ToSegment(px, py, i) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - a[0]) * dx + (py - a[1]) * dy) / len2;
    t = Math.min(1, Math.max(0, t));
    const cx = a[0] + dx * t;
    const cy = a[1] + dy * t;
    return { d2: (px - cx) * (px - cx) + (py - cy) * (py - cy), t, cx, cy };
  }

  /**
   * Nearest point on the centreline to (x, y). `hint` is the caller's last
   * sample index; the search covers a window around it, plus a full scan when
   * the hint is stale (a fresh spawn or a teleport).
   */
  function nearest(x, y, hint) {
    let best = null;
    let bestIndex = 0;
    const start = Number.isInteger(hint) ? hint : 0;
    const span = Number.isInteger(hint) ? LOCAL_SEARCH : count;
    for (let k = -span; k <= span; k += 1) {
      const i = (((start + k) % count) + count) % count;
      const r = dist2ToSegment(x, y, i);
      if (best === null || r.d2 < best.d2) {
        best = r;
        bestIndex = i;
      }
    }
    // Progress along the line at the nearest point.
    const segLen = s[bestIndex + 1] - s[bestIndex] || 1;
    const prog = s[bestIndex] + best.t * segLen;
    const dx = x - best.cx;
    const dy = y - best.cy;
    const h = heading[bestIndex];
    // Signed lateral offset: positive is left of the direction of travel.
    const lateral = -dx * Math.sin(h) + dy * Math.cos(h);
    return { s: prog, index: bestIndex, dist: Math.sqrt(best.d2), lateral, x: best.cx, y: best.cy, heading: h };
  }

  /** How sharply the road turns `ahead` pixels from `dist`: 0 is straight. */
  function curvatureAhead(dist, ahead) {
    const h0 = sampleAt(dist).heading;
    const h1 = sampleAt(dist + ahead).heading;
    let dh = h1 - h0;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    return Math.abs(dh);
  }

  const boosts = (def.boosts ?? []).map((frac) => {
    const p = sampleAt(frac * length);
    return { s: frac * length, x: p.x, y: p.y, heading: p.heading };
  });

  const landmarks = (def.landmarks ?? []).map((mark) => {
    const p = sampleAt(mark.s * length);
    return { ...mark, x: p.x, y: p.y, heading: p.heading };
  });

  return {
    def,
    samples,
    count,
    length,
    halfWidth,
    world: WORLD,
    sampleAt,
    nearest,
    curvatureAhead,
    boosts,
    landmarks,
    wrapS,
  };
}
