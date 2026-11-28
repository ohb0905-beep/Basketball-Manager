import { LOCO_LOOPS, MOVE_CLIPS } from '../src/match/moves/clips';
import type { Key } from '../src/match/moves/keys';
import { FLOOR_ANKLE_Y, PoseTrack, type Pose } from '../src/match/moves/keys';
import { movePlan, movePos, MOVE_TIMING } from '../src/match/engine';

const DT = 1 / 240;
/** Every keyed clip: the moves and the locomotion loops. */
const KEYS: Record<string, Key[]> = {
  ...Object.fromEntries(Object.entries(MOVE_CLIPS).map(([n, d]) => [n, d.keys])),
  ...Object.fromEntries(Object.entries(LOCO_LOOPS).map(([n, l]) => [n, l.def.keys])),
};
const NAMES = Object.keys(KEYS);
/** Thigh + calf of the Quaternius character (rest pose, model scale): the two-bone IK's reach. */
const LEG = 0.429 + 0.459;
/** Hip joints relative to the pelvis bone (rest pose). */
const HIP: Record<'R' | 'L', [number, number, number]> = { R: [-0.114, 0.022, 0.007], L: [0.114, 0.022, 0.007] };

function rotate(deg: [number, number, number] | undefined, v: [number, number, number]): [number, number, number] {
  // Same order as the rig: yaw * pitch * roll.
  const [p, y, r] = (deg ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
  let [x, yy, z] = v;
  [x, yy] = [x * Math.cos(r) - yy * Math.sin(r), x * Math.sin(r) + yy * Math.cos(r)];
  [yy, z] = [yy * Math.cos(p) - z * Math.sin(p), yy * Math.sin(p) + z * Math.cos(p)];
  [x, z] = [x * Math.cos(y) + z * Math.sin(y), -x * Math.sin(y) + z * Math.cos(y)];
  return [x, yy, z];
}

function sample(name: string): Pose[] {
  const track = new PoseTrack(KEYS[name]);
  const out: Pose[] = [];
  for (let t = 0; t <= track.dur + 1e-9; t += DT) out.push(track.at(t));
  return out;
}

const planted = (p: Pose, s: 'R' | 'L') => p[`foot${s}`][1] <= FLOOR_ANKLE_Y + 0.004;

describe.each(NAMES)('%s', (name) => {
  const poses = sample(name);

  test('a planted foot does not slide on the floor', () => {
    for (const s of ['R', 'L'] as const) {
      let slide = 0;
      let worst = 0;
      for (let i = 1; i < poses.length; i++) {
        const a = poses[i - 1][`foot${s}`];
        const b = poses[i][`foot${s}`];
        if (planted(poses[i - 1], s) && planted(poses[i], s)) slide += Math.hypot(b[0] - a[0], b[2] - a[2]);
        else slide = 0;
        worst = Math.max(worst, slide);
      }
      // A foot touching down still closes its last millimetres of height and step together.
      expect(worst, `foot ${s}`).toBeLessThan(0.02);
    }
  });

  test('feet stay on or above the floor', () => {
    for (const p of poses) {
      expect(p.footR[1]).toBeGreaterThanOrEqual(FLOOR_ANKLE_Y - 1e-9);
      expect(p.footL[1]).toBeGreaterThanOrEqual(FLOOR_ANKLE_Y - 1e-9);
    }
  });

  test('the legs reach the planted feet (else the IK would pull the foot off its spot)', () => {
    // In the air the keyed feet are often out of reach and the leg simply straightens; that
    // is harmless. On the floor it would drag the foot.
    for (const p of poses) {
      const [tx, tz] = p.travel ?? [0, 0];
      for (const s of ['R', 'L'] as const) {
        if (!planted(p, s)) continue;
        const h = rotate(p.hipsRot, HIP[s]);
        const hip = [p.hips[0] + h[0], p.hips[1] + h[1], p.hips[2] + h[2]];
        const f = p[`foot${s}`];
        const d = Math.hypot(f[0] - tx - hip[0], f[1] - hip[1], f[2] - tz - hip[2]);
        // Standing already has the leg straight; allow the hip estimate's error.
        expect(d, `foot ${s}`).toBeLessThan(LEG + 0.015);
      }
    }
  });

  test('the pelvis and travel move without velocity jumps', () => {
    // A jump in velocity stays the same size however finely it is sampled; acceleration
    // shrinks with the step. At 1/2000 s even a dunk's take-off changes speed by < 0.05 m/s.
    const track = new PoseTrack(KEYS[name]);
    const h = 1 / 2000;
    let worst = 0;
    for (let t = 2 * h; t <= track.dur; t += h) {
      const [a, b, c] = [track.at(t - 2 * h), track.at(t - h), track.at(t)];
      const tr = [track.travel(t - 2 * h), track.travel(t - h), track.travel(t)];
      for (const k of [0, 1, 2]) worst = Math.max(worst, Math.abs((c.hips[k] - b.hips[k] - (b.hips[k] - a.hips[k])) / h));
      for (const k of [0, 1]) worst = Math.max(worst, Math.abs((tr[2][k] - tr[1][k] - (tr[1][k] - tr[0][k])) / h));
    }
    expect(worst).toBeLessThan(0.05);
  });

  test('hand orientations stay well defined (no wrist flips through a degenerate frame)', () => {
    for (const p of poses) {
      for (const k of ['fingersR', 'palmR', 'fingersL', 'palmL'] as const) expect(Math.hypot(...p[k]!)).toBeGreaterThan(0.99);
    }
  });
});

test('layups and dunks end up at the rim from different distances', () => {
  const hoop = { x: 10, y: 3.05, z: 0 };
  for (const move of ['layup', 'dunk'] as const) {
    for (const dist of [1.2, 1.8, 2.4]) {
      const plan = movePlan(move, hoop.x - dist, 0, hoop, 1.98);
      const end = MOVE_TIMING[move].release;
      const at = movePos(plan, move, end);
      const left = Math.hypot(hoop.x - at.x, hoop.z - at.z);
      expect(left, `${move} from ${dist} m`).toBeLessThan(0.7);
      expect(left).toBeGreaterThan(0.2);
      // The catch-up happens in the jump itself, not in a stride's brief flight before it.
      expect(plan.win[0]).toBeGreaterThan(0.15);
      expect(plan.win[1] - plan.win[0]).toBeGreaterThan(0.25);
      // No lunge: horizontal speed in the air stays human (< 7 m/s).
      let prev = movePos(plan, move, 0);
      for (let t = 0.01; t <= end; t += 0.01) {
        const p = movePos(plan, move, t);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z) / 0.01).toBeLessThan(7);
        prev = p;
      }
    }
  }
});

test('mirrored dribble moves travel the other way', () => {
  const hoop = { x: 10, y: 3.05, z: 0 };
  const r = movePos(movePlan('crossover', 0, 0, hoop, 1.9), 'crossover', 0.8);
  const l = movePos(movePlan('crossoverL', 0, 0, hoop, 1.9), 'crossoverL', 0.8);
  expect(r.x).toBeCloseTo(l.x, 6);
  expect(r.z).toBeCloseTo(-l.z, 6);
  // Facing +X, the player's left is -Z: the right-to-left crossover steps left.
  expect(r.z).toBeLessThan(-0.3);
});

test('a move picks the player up at the speed they arrive with', () => {
  const hoop = { x: 10, y: 3.05, z: 0 };
  const h = 1e-4;
  for (const move of ['layup', 'floater', 'dunk', 'jumper', 'crossover'] as const) {
    for (const speed of [0, 2, 4.5, 6]) {
      const vIn = { x: speed, z: 0 }; // running straight at the hoop
      const plan = movePlan(move, hoop.x - 3, 0, hoop, 1.95, vIn);
      const a = movePos(plan, move, 0);
      const b = movePos(plan, move, h);
      expect(Math.hypot((b.x - a.x) / h - vIn.x, (b.z - a.z) / h - vIn.z), `${move} at ${speed} m/s`).toBeLessThan(0.05);
    }
  }
});

describe.each(Object.keys(LOCO_LOOPS))('%s loops seamlessly', (name) => {
  const { def, speed } = LOCO_LOOPS[name as keyof typeof LOCO_LOOPS];
  const track = new PoseTrack(def.keys);
  const a = track.at(0);
  const b = track.at(track.dur);
  const [tx, tz] = track.travel(track.dur);

  test('the end pose is the start pose, one cycle further on', () => {
    for (const k of ['hips', 'handR', 'handL'] as const) for (const c of [0, 1, 2]) expect(b[k][c]).toBeCloseTo(a[k][c], 6);
    for (const k of ['footR', 'footL'] as const) {
      expect(b[k][0] - tx).toBeCloseTo(a[k][0], 6);
      expect(b[k][1]).toBeCloseTo(a[k][1], 6);
      expect(b[k][2] - tz).toBeCloseTo(a[k][2], 6);
    }
  });

  test('it travels at a steady speed (the body moves like the player it is played on)', () => {
    for (let t = 0; t <= track.dur; t += track.dur / 50) {
      const [x, z] = track.travel(t);
      expect(Math.hypot(x, z)).toBeCloseTo(speed * t, 3);
    }
  });
});
