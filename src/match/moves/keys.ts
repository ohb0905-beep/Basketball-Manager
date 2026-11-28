// SPIKE: keyed poses -> pose at any time. Pure maths (no three.js) so the match engine can
// read a move's travel too.
//
// Interpolation is a cubic Hermite per channel with tangents from the real key times and a
// Fritsch-Carlson limiter: it never overshoots a key (feet stay on the floor, a held value
// stays held) and velocity is continuous across keys. Hand orientation (fingers + palm) is
// interpolated as a rotation, so a wrist flick turns the hand instead of collapsing it.

export type Vec = [number, number, number];
export type Vec2 = [number, number];

/**
 * A pose in character space (model scale, 1.81 m tall, feet on y=0, facing +Z, the
 * character's right hand on -X). Everything rides with the character except the feet:
 * footR/footL are on the floor frame where the move started ("move space"), and `travel`
 * is how far the character has moved in that frame. A planted foot is a foot whose key
 * value does not change, so the body travels over it without sliding it.
 */
export type Pose = {
  /** Pelvis bone position. Standing: [0, 0.95, -0.04]. */
  hips: Vec;
  /** Degrees: pitch (forward lean +), yaw (turn to the character's left +), roll. */
  hipsRot?: Vec;
  /** Degrees over spine_01..03 on top of the hips: pitch (forward +), yaw, roll. */
  spine?: Vec;
  /** Degrees: pitch (look down +), yaw (left +). */
  head?: Vec;
  handR: Vec;
  handL: Vec;
  /** Direction the elbow points (IK pole). */
  elbowR?: Vec;
  elbowL?: Vec;
  /** Direction the fingers point. */
  fingersR?: Vec;
  fingersL?: Vec;
  /** Palm normal. */
  palmR?: Vec;
  palmL?: Vec;
  /** 0 = flat hand, 1 = fist. Default 0.25 (relaxed). */
  curlR?: number;
  curlL?: number;
  /** Ankle positions (foot bone) in move space. Standing: [-0.11, 0.086, -0.09] for the right. */
  footR: Vec;
  footL: Vec;
  kneeR?: Vec;
  kneeL?: Vec;
  /** Direction from ankle to ball of the foot. */
  toeR?: Vec;
  toeL?: Vec;
  /** Where the character's root is in move space: [x (its left +), z (forward +)]. Default [0, 0]. */
  travel?: Vec2;
};

/**
 * A key lists only what changes; fields it leaves out hold the previous key's value.
 * `travelVel` pins the travel's velocity at this key (m/s, [x, z]) instead of letting the
 * curve choose it: a move entered at a run starts with the runner's speed.
 */
export type Key = { t: number; pose: Partial<Pose>; travelVel?: Vec2 };
export type FullKey = { t: number; pose: Pose };

/** Ankle height with the foot flat on the floor. */
export const FLOOR_ANKLE_Y = 0.086;

/** What the rig uses when a field was never keyed. */
const DEFAULTS: Partial<Pose> = {
  hipsRot: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  elbowR: [-0.5, -1, -0.6],
  elbowL: [0.5, -1, -0.6],
  kneeR: [0, 0, 1],
  kneeL: [0, 0, 1],
  toeR: [0, -0.55, 1],
  toeL: [0, -0.55, 1],
  curlR: 0.25,
  curlL: 0.25,
  travel: [0, 0],
};

/** Fill every key with the fields of the key before it (or the defaults), so each key is a full pose. */
export function fillKeys(keys: Key[]): FullKey[] {
  const out: FullKey[] = [];
  let prev: Partial<Pose> = DEFAULTS;
  for (const k of keys) {
    const pose = { ...prev, ...k.pose } as Pose;
    out.push({ t: k.t, pose });
    prev = pose;
  }
  return out;
}

// ---- scalar monotone Hermite --------------------------------------------------------------

/** Fritsch-Carlson tangents for knots (ts, ys): zero at the ends and at every local extremum. */
function tangents(ts: number[], ys: number[]): number[] {
  const n = ts.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (ts[i + 1] - ts[i] || 1e-6));
  const m = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1];
    const b = d[i];
    if (a * b <= 0) continue;
    // Weighted harmonic mean (Fritsch-Butland): monotone and C1 with uneven key spacing.
    const h0 = ts[i] - ts[i - 1];
    const h1 = ts[i + 1] - ts[i];
    const w0 = 2 * h1 + h0;
    const w1 = h1 + 2 * h0;
    m[i] = (w0 + w1) / (w0 / a + w1 / b);
  }
  return m;
}

function hermite(y0: number, y1: number, m0: number, m1: number, h: number, k: number): number {
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * y0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * y1 + (k3 - k2) * h * m1;
}

/** A channel of numbers keyed at times ts, sampled with the monotone Hermite. */
class Channel {
  private readonly m: number[];
  constructor(
    private readonly ts: number[],
    private readonly ys: number[],
    /** Velocities to use at some knots instead of the computed ones. */
    fixed?: (number | undefined)[],
  ) {
    this.m = tangents(ts, ys);
    fixed?.forEach((v, i) => {
      if (v !== undefined) this.m[i] = v;
    });
  }
  at(t: number): number {
    const { ts, ys, m } = this;
    if (t <= ts[0]) return ys[0];
    const n = ts.length;
    if (t >= ts[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && ts[i + 1] <= t) i++;
    const h = ts[i + 1] - ts[i];
    return hermite(ys[i], ys[i + 1], m[i], m[i + 1], h, (t - ts[i]) / h);
  }
}

// ---- hand orientation as a rotation -------------------------------------------------------

type Q = [number, number, number, number]; // x, y, z, w
const norm = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Rotation whose X axis is `fingers` and whose Y axis is `palm` (made perpendicular), as the rig orients the hand. */
function frameToQuat(fingers: Vec, palm: Vec): Q {
  const x = norm(fingers);
  const pd = dot(palm, x);
  let y: Vec = [palm[0] - x[0] * pd, palm[1] - x[1] * pd, palm[2] - x[2] * pd];
  if (Math.hypot(...y) < 1e-6) y = Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  y = norm(y);
  const z = cross(x, y);
  // Columns x, y, z -> quaternion.
  const [m00, m10, m20] = x;
  const [m01, m11, m21] = y;
  const [m02, m12, m22] = z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

function rotate(q: Q, v: Vec): Vec {
  const [x, y, z, w] = q;
  const u: Vec = [x, y, z];
  const uv = cross(u, v);
  const uuv = cross(u, uv);
  return [v[0] + 2 * (w * uv[0] + uuv[0]), v[1] + 2 * (w * uv[1] + uuv[1]), v[2] + 2 * (w * uv[2] + uuv[2])];
}

// ---- tracks for a whole move ----------------------------------------------------------------

const HAND_FIELDS = new Set(['fingersR', 'palmR', 'fingersL', 'palmL']);

/** A move's keys compiled into per-channel curves; sample with `.at(t)`. */
export class PoseTrack {
  readonly keys: FullKey[];
  readonly dur: number;
  private readonly channels = new Map<string, Channel[]>();
  private readonly numeric = new Set<string>();
  private readonly hands: Record<'R' | 'L', Channel[] | null> = { R: null, L: null };

  constructor(raw: Key[]) {
    this.keys = fillKeys(raw);
    this.dur = this.keys[this.keys.length - 1].t;
    const ts = this.keys.map((k) => k.t);
    for (const s of ['R', 'L'] as const) {
      const fk = `fingers${s}` as const;
      const pk = `palm${s}` as const;
      if (!this.keys.every((k) => k.pose[fk] && k.pose[pk])) continue;
      const qs = this.keys.map((k) => frameToQuat(k.pose[fk]!, k.pose[pk]!));
      // Same hemisphere as the key before, so each step turns the short way.
      for (let i = 1; i < qs.length; i++) {
        const a = qs[i - 1];
        const b = qs[i];
        if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) qs[i] = [-b[0], -b[1], -b[2], -b[3]];
      }
      this.hands[s] = [0, 1, 2, 3].map((c) => new Channel(ts, qs.map((q) => q[c])));
    }
    const fields = new Set(this.keys.flatMap((k) => Object.keys(k.pose)));
    for (const f of fields) {
      if (HAND_FIELDS.has(f) && this.hands[f.endsWith('R') ? 'R' : 'L']) continue;
      const vals = this.keys.map((k) => (k.pose as Record<string, number | number[] | undefined>)[f]);
      // A field keyed only from some point on holds its first value before that.
      const first = vals.find((v) => v !== undefined)!;
      const filled = vals.map((v) => v ?? first);
      if (typeof first === 'number') {
        this.numeric.add(f);
        this.channels.set(f, [new Channel(ts, filled as number[])]);
      } else {
        const dim = (first as number[]).length;
        const fixed = f === 'travel' ? raw.map((k) => k.travelVel) : null;
        this.channels.set(
          f,
          Array.from(
            { length: dim },
            (_, c) => new Channel(ts, (filled as number[][]).map((v) => v[c]), fixed?.map((v) => v?.[c])),
          ),
        );
      }
    }
  }

  at(t: number): Pose {
    const out: Record<string, unknown> = {};
    for (const [f, ch] of this.channels) out[f] = this.numeric.has(f) ? ch[0].at(t) : ch.map((c) => c.at(t));
    for (const s of ['R', 'L'] as const) {
      const h = this.hands[s];
      if (!h) continue; // not keyed on every key: plain channels (above) instead
      const q = h.map((c) => c.at(t)) as Q;
      const l = Math.hypot(...q) || 1;
      const qn: Q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
      out[`fingers${s}`] = rotate(qn, [1, 0, 0]);
      out[`palm${s}`] = rotate(qn, [0, 1, 0]);
    }
    const p = out as unknown as Pose;
    // Belt and braces: an ankle never goes through the floor.
    p.footR[1] = Math.max(p.footR[1], FLOOR_ANKLE_Y);
    p.footL[1] = Math.max(p.footL[1], FLOOR_ANKLE_Y);
    return p;
  }

  /** The character's travel in move space at time t: [x (its left +), z (forward +)]. */
  travel(t: number): Vec2 {
    const ch = this.channels.get('travel');
    return ch ? [ch[0].at(t), ch[1].at(t)] : [0, 0];
  }

  /**
   * Both feet off the floor around time `around` (e.g. the release): [take-off, landing].
   * Null if the character is on the floor then. A stride's short flight before a jump is
   * a separate window.
   */
  airWindow(around: number, step = 1 / 240): [number, number] | null {
    const up = (t: number) => {
      const p = this.at(t);
      return p.footR[1] > FLOOR_ANKLE_Y + 0.02 && p.footL[1] > FLOOR_ANKLE_Y + 0.02;
    };
    if (!up(around)) return null;
    let t0 = around;
    while (t0 - step >= 0 && up(t0 - step)) t0 -= step;
    let t1 = around;
    while (t1 + step <= this.dur && up(t1 + step)) t1 += step;
    return [t0, t1];
  }
}

/** Pose at time t (compiles the keys each call: use PoseTrack for repeated sampling). */
export function poseAt(keys: FullKey[] | Key[], t: number): Pose {
  return new PoseTrack(keys as Key[]).at(t);
}
