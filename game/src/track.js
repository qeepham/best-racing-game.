// track.js — turns a loop of control points into a drivable circuit:
// a dense centreline polyline, cumulative distances, nearest-point queries,
// curvature for corner speeds, and the racing line the AI follows.

import { TRACK_WIDTH } from './config.js';

const DENSE_PER_SEGMENT = 26;

// Closed Catmull-Rom through the control points.
function catmullRomLoop(points, perSegment) {
  const dense = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      const t = j / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      dense.push({ x, y });
    }
  }
  return dense;
}

export class Track {
  constructor(definition) {
    this.def = definition;
    this.name = definition.name;
    this.points = catmullRomLoop(definition.points, DENSE_PER_SEGMENT);
    this.count = this.points.length;
    // Cumulative distance along the loop, plus heading at every point.
    this.cumulative = new Array(this.count + 1);
    this.cumulative[0] = 0;
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.cumulative[i + 1] = this.cumulative[i] + Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = this.cumulative[this.count];
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      this.points[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    // Signed curvature at every point, from the heading change over a window.
    this.curvature = new Array(this.count);
    const window = 6;
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - window + this.count) % this.count];
      const b = this.points[(i + window) % this.count];
      let turn = b.angle - a.angle;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      const arc = this.distanceBetween(i - window, i + window);
      this.curvature[i] = arc > 0 ? turn / arc : 0;
    }
    this.halfWidth = TRACK_WIDTH / 2;
  }

  distanceBetween(i, j) {
    const n = this.count;
    const a = ((i % n) + n) % n;
    const b = ((j % n) + n) % n;
    if (b >= a) return this.cumulative[b] - this.cumulative[a];
    return this.length - (this.cumulative[a] - this.cumulative[b]);
  }

  wrapDistance(d) {
    let v = d % this.length;
    if (v < 0) v += this.length;
    return v;
  }

  // Point (with heading) at a distance along the loop.
  pointAt(distance) {
    const d = this.wrapDistance(distance);
    // Binary search on the cumulative table.
    let lo = 0;
    let hi = this.count;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] <= d) lo = mid;
      else hi = mid;
    }
    const p0 = this.points[lo];
    const p1 = this.points[(lo + 1) % this.count];
    const seg = this.cumulative[lo + 1] - this.cumulative[lo] || 1;
    const t = (d - this.cumulative[lo]) / seg;
    const angle = p0.angle + shortestTurn(p0.angle, p1.angle) * t;
    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
      angle,
      index: lo,
      progress: d,
    };
  }

  // Closest centreline point to (x, y): index, distance along the loop,
  // lateral offset (positive = left of travel) and straight-line gap.
  nearest(x, y) {
    let best = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = i;
      }
    }
    const p = this.points[best];
    // Refine with the neighbouring segment so progress is smooth.
    const next = this.points[(best + 1) % this.count];
    const segX = next.x - p.x;
    const segY = next.y - p.y;
    const segLenSq = segX * segX + segY * segY || 1;
    let t = ((x - p.x) * segX + (y - p.y) * segY) / segLenSq;
    t = Math.max(0, Math.min(1, t));
    const segLen = this.cumulative[best + 1] - this.cumulative[best];
    const progress = this.cumulative[best] + segLen * t;
    const cx = p.x + segX * t;
    const cy = p.y + segY * t;
    const gap = Math.hypot(x - cx, y - cy);
    // Lateral offset: cross product of heading with (car - centreline).
    const lateral = (x - cx) * -Math.sin(p.angle) + (y - cy) * Math.cos(p.angle);
    return { index: best, progress, gap, lateral };
  }

  isOffTrack(x, y) {
    return this.nearest(x, y).gap > this.halfWidth - 6;
  }

  // Fastest speed (px/s) the corner at this distance allows, from curvature.
  cornerSpeedAt(distance, lateralAccel) {
    const p = this.pointAt(distance);
    const k = Math.abs(this.curvature[p.index]);
    if (k < 0.00012) return Infinity;
    return Math.sqrt(lateralAccel / k);
  }

  // The racing line: centreline eased toward the inside of the next corner.
  racingPointAt(distance, lookAhead) {
    const ahead = this.pointAt(distance + lookAhead);
    const k = this.curvature[ahead.index];
    const shift = clamp(-k * 9000, -26, 26);
    const nx = -Math.sin(ahead.angle);
    const ny = Math.cos(ahead.angle);
    return { x: ahead.x + nx * shift, y: ahead.y + ny * shift, angle: ahead.angle };
  }
}

export function shortestTurn(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
