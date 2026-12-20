/*
 * The semis at Gordon Food Service's distribution centre (GfsIsland), worked
 * out once as a table of poses. Three trucks share three docks in turn: every
 * period one truck pulls out of its dock and leaves, and then the next drives
 * in off the road, turns into the truck court, pulls past its dock and backs
 * in. Only one moves through the court at a time, so none ever meet.
 *
 * A truck is a tractor and a trailer. Driving forward, the tractor's fifth
 * wheel (the hitch) runs along the path and the trailer's axle trails it
 * (a tractrix); backing, it is the other way round: the trailer's axle runs
 * back along the path into the dock and the tractor trails it, as a driver
 * steers it. Everything is in the island's frame (x across the view, z toward
 * the camera).
 */

export type Pt = [number, number];

export const LANE_IN = 0.37; // the road's near lane, heading -x (arrivals)
export const LANE_OUT = 0.47; // its far lane, heading +x (departures)
export const DRIVE_X = 0.2; // the court's entrance off the road
export const PULL_Z = 0.1; // the lane across the court, in front of the docks
export const DOCK_Z = -0.7; // the warehouse's dock face
export const ROAD_END = 2.05; // trucks start and finish this far out, beyond the island's walls
export const HITCH_TO_AXLE = 0.3; // trailer: kingpin to the middle of its tandem
export const AXLE_TO_REAR = 0.06;
export const HITCH_TO_FRONT = 0.15; // tractor: fifth wheel to its front axle
export const LOOP_DOCKS = [0.05, -0.2, -0.45];
const STRAIGHT_IN = 0.5; // the last of the backing move, straight into the dock
const DEP_LEAD = 5; // into each period, the arrival starts once the departure has cleared the court
const HZ = 30;
const STEP = 1 / 120;

/** a polyline with its corners rounded (quadratic curves of radius up to r), densely sampled */
export function smoothPath(pts: Pt[], r: number, step = 0.008): Pt[] {
  const out: Pt[] = [];
  const line = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = out.length ? 1 : 0; i <= n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  };
  let from = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const c = pts[i];
    if (i === pts.length - 1) {
      line(from, c);
      break;
    }
    const n = pts[i + 1];
    const l0 = Math.hypot(c[0] - from[0], c[1] - from[1]);
    const l1 = Math.hypot(n[0] - c[0], n[1] - c[1]);
    const k = Math.min(r, l0 * 0.5, l1 * 0.5);
    const a: Pt = [c[0] + ((from[0] - c[0]) * k) / l0, c[1] + ((from[1] - c[1]) * k) / l0];
    const b: Pt = [c[0] + ((n[0] - c[0]) * k) / l1, c[1] + ((n[1] - c[1]) * k) / l1];
    line(from, a);
    const m = Math.max(4, Math.ceil((k * 1.6) / step));
    for (let j = 1; j <= m; j++) {
      const t = j / m;
      out.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]]);
    }
    from = b;
  }
  return out;
}

/** a cubic Bézier, densely sampled */
export function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, step = 0.008): Pt[] {
  const est = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const n = Math.max(8, Math.ceil(est / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = (1 - t) ** 3;
    const b = 3 * (1 - t) ** 2 * t;
    const c = 3 * (1 - t) * t * t;
    const d = t ** 3;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]] as Pt;
  });
}

/**
 * A path with a speed profile: slow through tight turns (by curvature), never
 * faster than `vmax`, starting and ending at rest, with limited acceleration.
 * `at(t)` gives the point and the direction of travel t seconds in.
 */
export function drive(pts: Pt[], vmax: number, acc = 0.3) {
  const n = pts.length;
  const ds = pts.map((p, i) => (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  const lim = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 4)];
    const b = pts[i];
    const c = pts[Math.min(n - 1, i + 4)];
    const h0 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h1 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = Math.abs(h1 - h0);
    if (d > Math.PI) d = Math.PI * 2 - d;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]);
    const radius = d > 1e-4 ? len / d : 99;
    return Math.min(vmax, Math.max(0.1, radius * 1.5));
  });
  const v = new Array(n).fill(0);
  for (let i = 1; i < n; i++) v[i] = Math.min(lim[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * ds[i]));
  v[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * acc * ds[i + 1]));
  const t = new Array(n).fill(0);
  for (let i = 1; i < n; i++) t[i] = t[i - 1] + (2 * ds[i]) / Math.max(1e-3, v[i - 1] + v[i]);
  const duration = t[n - 1];
  const at = (time: number): { p: Pt; dir: Pt } => {
    const tt = Math.min(Math.max(time, 0), duration);
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= tt) lo = mid;
      else hi = mid;
    }
    const k = t[hi] > t[lo] ? (tt - t[lo]) / (t[hi] - t[lo]) : 0;
    const a = pts[lo];
    const b = pts[hi];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
  };
  return { duration, at };
}

/** one truck's poses: per frame (at HZ) hitch x, z, tractor yaw, axle x, z, trailer yaw, reversing (0/1), shown (0/1), dock door (0..1) */
export interface TruckTable {
  frames: Float32Array;
  count: number;
  /** absolute loop time at which this truck's table starts */
  offset: number;
}
export const FIELDS = 9;

const yaw = (from: Pt, to: Pt) => Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
const norm = (x: number, z: number): Pt => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};

/** the arrival (in off the road, round into the court, past the dock) for a dock */
function arrivalPath(dock: number) {
  return drive(
    smoothPath(
      [
        [ROAD_END, LANE_IN],
        [DRIVE_X, LANE_IN],
        [DRIVE_X, PULL_Z],
        [dock - 0.55, PULL_Z],
      ],
      0.14,
    ),
    0.42,
  );
}

/** everything at once: the period, the loop, and each truck's table */
export function planTrucks() {
  const arrivals = LOOP_DOCKS.map(arrivalPath);
  // the backing move depends on where the trailer ends up; estimate it with a dry run
  const tables: TruckTable[] = [];
  const runs = LOOP_DOCKS.map((dock, j) => simulate(dock, arrivals[j]));
  const period = Math.ceil(Math.max(...runs.map((r) => r.arriveEnd)) + DEP_LEAD + 1.5);
  const loop = period * 3;
  LOOP_DOCKS.forEach((dock, j) => {
    const depart = 2 * period - DEP_LEAD; // relative to this truck's arrival
    const r = simulate(dock, arrivals[j], depart, loop);
    tables.push({ frames: r.frames, count: r.count, offset: j * period + DEP_LEAD });
  });
  return { period, loop, tables };
}

function simulate(dock: number, arrive: ReturnType<typeof drive>, departAt = 1e9, loop = 0) {
  const frames: number[] = [];
  let H: Pt = arrive.at(0).p;
  let A: Pt = [H[0] + HITCH_TO_AXLE, H[1]];
  let F: Pt = [H[0] - HITCH_TO_FRONT, H[1]];
  const total = loop || arrive.duration + 30;
  let back: ReturnType<typeof drive> | null = null;
  let out: ReturnType<typeof drive> | null = null;
  let arriveEnd = 0;
  let parkedAt = 0;
  let gone = 1e9;
  let k = 0;
  for (let time = 0; time <= total + 1e-6; time += STEP, k++) {
    let reversing = 0;
    let shown = 1;
    if (time <= arrive.duration) {
      const s = arrive.at(time);
      H = s.p;
      F = [H[0] + s.dir[0] * HITCH_TO_FRONT, H[1] + s.dir[1] * HITCH_TO_FRONT];
      const d = norm(A[0] - H[0], A[1] - H[1]);
      A = [H[0] + d[0] * HITCH_TO_AXLE, H[1] + d[1] * HITCH_TO_AXLE];
    } else if (!back || time <= arrive.duration + back.duration) {
      if (!back) {
        // back the trailer from where it stands, round into the dock
        const rear = norm(A[0] - H[0], A[1] - H[1]);
        const target: Pt = [dock, DOCK_Z + AXLE_TO_REAR];
        // round the corner, then a straight run in, long enough for the tractor to square up behind
        const lineUp: Pt = [target[0], target[1] + STRAIGHT_IN];
        const curve = bezier(A, [A[0] + rear[0] * 0.2, A[1] + rear[1] * 0.2], [lineUp[0], lineUp[1] + 0.2], lineUp);
        const n = Math.ceil(STRAIGHT_IN / 0.008);
        for (let i = 1; i <= n; i++) curve.push([target[0], lineUp[1] - (STRAIGHT_IN * i) / n]);
        back = drive(curve, 0.17, 0.2);
      }
      const s = back.at(time - arrive.duration);
      A = s.p;
      const d = norm(H[0] - A[0], H[1] - A[1]);
      H = [A[0] + d[0] * HITCH_TO_AXLE, A[1] + d[1] * HITCH_TO_AXLE];
      const f = norm(F[0] - H[0], F[1] - H[1]);
      F = [H[0] + f[0] * HITCH_TO_FRONT, H[1] + f[1] * HITCH_TO_FRONT];
      // over the last of the move the driver straightens the rig behind the trailer
      const p = (time - arrive.duration) / back.duration;
      const w = p < 0.55 ? 0 : Math.min(1, ((p - 0.55) / 0.45) ** 2) * 0.06;
      if (w) {
        const hz = norm(H[0] - A[0], H[1] - A[1]);
        const sx = hz[0] * (1 - w);
        const sz = hz[1] * (1 - w) + w;
        const st = norm(sx, sz);
        H = [A[0] + st[0] * HITCH_TO_AXLE, A[1] + st[1] * HITCH_TO_AXLE];
        const ft = norm((F[0] - H[0]) * (1 - w), (F[1] - H[1]) * (1 - w) + w);
        F = [H[0] + ft[0] * HITCH_TO_FRONT, H[1] + ft[1] * HITCH_TO_FRONT];
      }
      if (p >= 1) {
        H = [A[0], A[1] + HITCH_TO_AXLE];
        F = [H[0], H[1] + HITCH_TO_FRONT];
      }
      reversing = 1;
      arriveEnd = arrive.duration + back.duration;
      parkedAt = arriveEnd;
    } else if (time < departAt) {
      // at the dock, loading
    } else if (!out || time <= departAt + out.duration) {
      if (!out) {
        out = drive(
          smoothPath(
            [
              [H[0], H[1]],
              [H[0], LANE_OUT],
              [ROAD_END, LANE_OUT],
            ],
            0.17,
          ),
          0.45,
        );
      }
      const s = out.at(time - departAt);
      H = s.p;
      F = [H[0] + s.dir[0] * HITCH_TO_FRONT, H[1] + s.dir[1] * HITCH_TO_FRONT];
      const d = norm(A[0] - H[0], A[1] - H[1]);
      A = [H[0] + d[0] * HITCH_TO_AXLE, H[1] + d[1] * HITCH_TO_AXLE];
      gone = departAt + out.duration;
    } else {
      shown = 0;
    }
    if (k % (120 / HZ) === 0) {
      // the dock door: up once the trailer is in, down before it leaves
      const up = parkedAt ? Math.min(1, Math.max(0, (time - parkedAt - 0.4) / 1.4)) * Math.min(1, Math.max(0, (departAt - 0.6 - time) / 1.4)) : 0;
      frames.push(H[0], H[1], yaw(H, F), A[0], A[1], yaw(A, H), reversing, shown && time < gone + 0.01 ? 1 : 0, up);
    }
  }
  return { frames: new Float32Array(frames), count: frames.length / FIELDS, arriveEnd };
}

/** a truck's pose at absolute loop time t (seconds), into `o` */
export function poseAt(table: TruckTable, loop: number, t: number, o: Float32Array) {
  const rel = (((t - table.offset) % loop) + loop) % loop;
  const f = Math.min(table.count - 1, Math.floor(rel * HZ));
  const g = Math.min(table.count - 1, f + 1);
  const k = rel * HZ - Math.floor(rel * HZ);
  const a = f * FIELDS;
  const b = g * FIELDS;
  for (let i = 0; i < FIELDS; i++) {
    let va = table.frames[a + i];
    let vb = table.frames[b + i];
    if (i === 2 || i === 5) {
      // angles: interpolate the short way round
      while (vb - va > Math.PI) vb -= Math.PI * 2;
      while (va - vb > Math.PI) vb += Math.PI * 2;
    }
    o[i] = i >= 6 ? va : va + (vb - va) * k;
    if (i === 8) o[i] = va + (vb - va) * k;
  }
  return o;
}
