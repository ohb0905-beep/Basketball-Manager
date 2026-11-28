// SPIKE: hand-keyed basketball moves for the Quaternius humanoid (right-handed player).
// Character space at model scale: 1.81 m tall, facing +Z, the right hand on -X.
// Each move lists its keys and where the ball is (which hand) over time; the engine
// reads the timing (release etc.) from MOVE_TIMING in ../engine-side data.
//
// The moves carry their own travel: `travel` is where the character is on the floor frame
// the move started in, and the feet are keyed on that frame too. A planted foot keeps the
// same value from key to key while the body travels over it, so it never slides; to move
// a foot, lift it (ankle above the floor) and put it down somewhere else.
import type { Key, Pose } from './keys';

/** A hand, both hands, a point in character space (a bounce on the floor), or released. */
export type BallHold = 'R' | 'L' | 'both' | 'free' | [number, number, number];
export type MoveDef = { keys: Key[]; ball: [number, BallHold][] };

const STAND: Pose = {
  hips: [0, 0.93, -0.05],
  hipsRot: [4, 0, 0],
  spine: [4, 0, 0],
  head: [0, 0, 0],
  footR: [-0.14, 0.086, -0.06],
  footL: [0.14, 0.086, -0.1],
  handR: [-0.24, 0.98, 0.02],
  handL: [0.24, 0.98, 0.02],
  elbowR: [-0.5, -1, -0.6],
  elbowL: [0.5, -1, -0.6],
  palmR: [1, 0, 0],
  palmL: [-1, 0, 0],
  fingersR: [0, -1, 0.1],
  fingersL: [0, -1, 0.1],
  toeR: [0, -0.55, 1],
  toeL: [0, -0.55, 1],
  curlR: 0.3,
  curlL: 0.3,
};

const pointed: [number, number, number] = [0, -1, 0.35];
const flat: [number, number, number] = [0, -0.55, 1];

// ---- Jump shot -------------------------------------------------------------------------
const jumper: MoveDef = {
  keys: [
    {
      t: 0,
      pose: {
        ...STAND,
        // Catch / triple threat: knees bent, ball at the waist in both hands.
        hips: [0, 0.86, -0.07],
        hipsRot: [10, 0, 0],
        spine: [8, 0, 0],
        head: [-6, 0, 0],
        footR: [-0.16, 0.086, -0.0],
        footL: [0.15, 0.086, -0.14],
        handR: [-0.13, 1.03, 0.2],
        palmR: [0.3, 0.8, 0.3],
        fingersR: [0.2, 0.2, 1],
        handL: [0.12, 1.1, 0.24],
        palmL: [-1, 0.1, 0],
        fingersL: [0, 0.4, 1],
        curlR: 0.15,
        curlL: 0.15,
      },
    },
    { t: 0.2, pose: { hips: [0, 0.79, -0.08], hipsRot: [14, 0, 0], spine: [10, 0, 0], handR: [-0.12, 0.98, 0.24], handL: [0.12, 1.05, 0.27] } },
    {
      t: 0.38,
      pose: {
        // Rising: legs extend, heels start to come up, ball comes up the middle past the face.
        hips: [0, 0.97, -0.05],
        hipsRot: [4, 0, 0],
        spine: [2, 0, 0],
        head: [-10, 0, 0],
        footR: [-0.16, 0.11, -0.01],
        footL: [0.15, 0.11, -0.15],
        toeR: [0, -0.8, 0.7],
        toeL: [0, -0.8, 0.7],
        handR: [-0.13, 1.48, 0.3],
        palmR: [0, 1, 0.2],
        fingersR: [0.15, 0.4, -1],
        elbowR: [-0.2, -1, 0.15],
        handL: [0.05, 1.58, 0.34],
        palmL: [-1, 0, 0],
        fingersL: [0, 1, 0.3],
      },
    },
    {
      t: 0.5,
      pose: {
        // Take-off at the set point: ball above the forehead, shooting elbow under it.
        hips: [0, 1.16, -0.04],
        hipsRot: [0, 0, 0],
        spine: [-2, 0, 0],
        footR: [-0.15, 0.17, -0.04],
        footL: [0.14, 0.16, -0.15],
        toeR: pointed,
        toeL: pointed,
        handR: [-0.12, 1.83, 0.14],
        palmR: [0, 1, 0.3],
        fingersR: [0.1, 0.3, -1],
        handL: [0.05, 1.92, 0.19],
      },
    },
    {
      t: 0.62,
      pose: {
        // Release at the top: arm extends up and out towards the rim, wrist snaps.
        hips: [0, 1.3, -0.03],
        spine: [-3, 0, 0],
        head: [-12, 0, 0],
        travel: [0, 0.06],
        footR: [-0.15, 0.32, 0.01],
        footL: [0.14, 0.31, -0.1],
        handR: [-0.12, 2.12, 0.28],
        palmR: [0, 0.35, 1],
        fingersR: [0, 1, -0.2],
        elbowR: [-0.2, -0.3, -1],
        handL: [0.17, 1.92, 0.2],
        palmL: [-1, 0, 0.2],
      },
    },
    {
      t: 0.74,
      pose: {
        // Follow-through: "reach into the cookie jar", fingers pointing down at the rim.
        hips: [0, 1.28, -0.03],
        travel: [0, 0.09],
        footR: [-0.15, 0.3, 0.04],
        footL: [0.14, 0.29, -0.07],
        handR: [-0.12, 2.1, 0.36],
        palmR: [0, -0.55, -0.8],
        fingersR: [0, -0.8, 0.6],
        curlR: 0.1,
        handL: [0.2, 1.86, 0.2],
      },
    },
    {
      t: 0.96,
      pose: {
        // Landing: knees absorb, arms start to come down, follow-through held.
        hips: [0, 0.84, -0.06],
        hipsRot: [8, 0, 0],
        spine: [6, 0, 0],
        head: [-6, 0, 0],
        travel: [0, 0.12],
        footR: [-0.15, 0.086, 0.07],
        footL: [0.14, 0.086, -0.03],
        toeR: flat,
        toeL: flat,
        handR: [-0.2, 1.55, 0.36],
        elbowR: [-0.6, -1, -0.4],
        fingersR: [0, -0.9, 0.4],
        handL: [0.24, 1.35, 0.2],
        palmL: [-1, 0, 0],
      },
    },
    { t: 1.35, pose: { ...STAND, hips: [0, 0.9, -0.05], footR: [-0.15, 0.086, 0.07], footL: [0.14, 0.086, -0.03] } },
  ],
  ball: [
    [0, 'both'],
    [0.5, 'R'],
    [0.62, 'free'],
  ],
};

// ---- Pull-up jumper: off the dribble at speed, a hop into a two-foot jump stop, then up ----
/** Shift keys later by `dt` and forward by `dz` on the floor (feet and travel). */
function shiftKeys(keys: Key[], dt: number, dz: number, dx = 0): Key[] {
  let travel = 0;
  return keys.map((k) => {
    const pose: Partial<Pose> = { ...k.pose };
    if (pose.footR) pose.footR = [pose.footR[0] + dx, pose.footR[1], pose.footR[2] + dz];
    if (pose.footL) pose.footL = [pose.footL[0] + dx, pose.footL[1], pose.footL[2] + dz];
    if (k.pose.travel) travel = k.pose.travel[1];
    pose.travel = [dx, travel + dz];
    return { t: k.t + dt, pose };
  });
}

// ---- Turning poses (back to the basket) ------------------------------------------------------
type V3 = [number, number, number];
/** Rotate a vector about the vertical by `deg` (positive turns +Z towards +X: to the character's left). */
function rotY(v: V3, deg: number): V3 {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
/** The body as if facing +Z, every field the rig turns (feet relative to the body). */
type Body = {
  hips: V3;
  hipsRot: V3;
  spine: V3;
  head: V3;
  handR: V3;
  handL: V3;
  elbowR: V3;
  elbowL: V3;
  palmR: V3;
  palmL: V3;
  fingersR: V3;
  fingersL: V3;
  footR: V3;
  footL: V3;
  kneeR: V3;
  kneeL: V3;
  toeR: V3;
  toeL: V3;
  curlR: number;
  curlL: number;
};
/**
 * A key for a body turned by `yaw` degrees and moved by `travel` on the floor. Every
 * direction and position turns with it; feet go to the floor frame, except pinned ones,
 * which are given in that frame directly (a pivot foot stays exactly where it is).
 */
function turned(t: number, yaw: number, travel: [number, number], b: Body, pin: { R?: V3; L?: V3 } = {}, extra: Partial<Key> = {}): Key {
  const onFloor = (f: V3): V3 => {
    const r = rotY(f, yaw);
    return [r[0] + travel[0], r[1], r[2] + travel[1]];
  };
  return {
    t,
    ...extra,
    pose: {
      hips: rotY(b.hips, yaw),
      hipsRot: [b.hipsRot[0], b.hipsRot[1] + yaw, b.hipsRot[2]],
      spine: b.spine,
      head: b.head,
      handR: rotY(b.handR, yaw),
      handL: rotY(b.handL, yaw),
      elbowR: rotY(b.elbowR, yaw),
      elbowL: rotY(b.elbowL, yaw),
      palmR: rotY(b.palmR, yaw),
      palmL: rotY(b.palmL, yaw),
      fingersR: rotY(b.fingersR, yaw),
      fingersL: rotY(b.fingersL, yaw),
      footR: pin.R ?? onFloor(b.footR),
      footL: pin.L ?? onFloor(b.footL),
      kneeR: rotY(b.kneeR, yaw),
      kneeL: rotY(b.kneeL, yaw),
      toeR: rotY(b.toeR, yaw),
      toeL: rotY(b.toeL, yaw),
      curlR: b.curlR,
      curlL: b.curlL,
      travel,
    },
  };
}
/** Where a body-relative foot lands on the floor for a given turn and travel. */
function floorAt(f: V3, yaw: number, travel: [number, number]): V3 {
  const r = rotY(f, yaw);
  return [r[0] + travel[0], r[1], r[2] + travel[1]];
}

/** Posting up: back to the basket, low and wide, ball high and tight in both hands. */
const POST: Body = {
  hips: [0, 0.82, -0.04],
  hipsRot: [14, 0, 0],
  spine: [10, 0, 0],
  head: [-6, 0, 0],
  handR: [-0.12, 1.15, 0.25],
  handL: [0.12, 1.15, 0.25],
  elbowR: [-1, -0.4, -0.3],
  elbowL: [1, -0.4, -0.3],
  palmR: [1, 0, 0],
  palmL: [-1, 0, 0],
  fingersR: [0, 0.3, 1],
  fingersL: [0, 0.3, 1],
  footR: [-0.26, 0.086, 0],
  footL: [0.26, 0.086, 0],
  kneeR: [-0.3, 0, 1],
  kneeL: [0.3, 0, 1],
  toeR: [0, -0.55, 1],
  toeL: [0, -0.55, 1],
  curlR: 0.15,
  curlL: 0.15,
};
/** Speed the pull-up is keyed to come in at (m/s, model scale). */
export const PULLUP_ENTRY = 3.0;
const PULLUP_STOP = 0.25; // when the jump shot proper starts
const PULLUP_DZ = 0.55; // ground covered by the hop and stop
const pullup: MoveDef = {
  keys: [
    {
      t: 0,
      travelVel: [0, PULLUP_ENTRY],
      pose: {
        ...STAND,
        // Last dribble picked up into both hands as the right foot lands.
        hips: [0, 0.9, 0.0],
        hipsRot: [10, 0, 0],
        spine: [8, 0, 0],
        head: [-6, 0, 0],
        footR: [-0.15, 0.086, 0.15],
        footL: [0.15, 0.16, -0.1],
        handR: [-0.2, 0.95, 0.24],
        palmR: [0.6, 0.6, 0.2],
        fingersR: [0.1, 0.2, 1],
        handL: [0.16, 1.02, 0.26],
        palmL: [-1, 0.1, 0],
        fingersL: [0, 0.4, 1],
        curlR: 0.15,
        curlL: 0.15,
      },
    },
    {
      t: 0.1,
      // Hop: both feet off the floor, ball tucked at the waist.
      pose: { hips: [0, 0.95, 0.02], travel: [0, 0.28], footR: [-0.15, 0.14, 0.45], footL: [0.15, 0.12, 0.4], handR: [-0.14, 1.0, 0.22], handL: [0.12, 1.07, 0.25] },
    },
    {
      t: 0.2,
      // Two-foot jump stop, square to the rim, knees loading.
      pose: { hips: [0, 0.84, -0.05], hipsRot: [12, 0, 0], travel: [0, 0.46], footR: [-0.16, 0.086, PULLUP_DZ], footL: [0.15, 0.086, PULLUP_DZ - 0.14] },
    },
    // ...and from there the jump shot, picked up from its gather; the body settles over the
    // planted feet for the last few centimetres (a jump stop takes ~0.15 s, not an instant).
    ...shiftKeys(jumper.keys, PULLUP_STOP, PULLUP_DZ).map((k, i) => (i === 0 ? { ...k, pose: { ...k.pose, travel: [0, 0.52] as [number, number] } } : k)),
  ],
  ball: [[0, 'both'], ...jumper.ball.slice(1).map(([t, h]) => [t + PULLUP_STOP, h] as [number, BallHold])],
};

// ---- Free throw: the jump shot's motion with the feet staying down (up on the toes) ----------
const freethrow: MoveDef = {
  keys: jumper.keys.map((k, i) => {
    const pose: Partial<Pose> = { ...k.pose, travel: [0, 0] };
    const base = jumper.keys[0].pose;
    // No jump: the pelvis only rises to tall-on-the-toes, the feet stay where they started.
    if (pose.hips && pose.hips[1] > 0.99) pose.hips = [pose.hips[0], 0.99, pose.hips[2]];
    if (i > 0 && pose.footR) pose.footR = [base.footR![0], Math.min(pose.footR[1], 0.13), base.footR![2]];
    if (i > 0 && pose.footL) pose.footL = [base.footL![0], Math.min(pose.footL[1], 0.13), base.footL![2]];
    return { t: k.t, pose };
  }),
  ball: jumper.ball,
};

// ---- Fadeaway: lean back away from the defender, right knee kicks up --------------------
const fadeaway: MoveDef = {
  keys: [
    { t: 0, pose: { ...jumper.keys[0].pose, hips: [0, 0.84, -0.06] } },
    { t: 0.2, pose: { hips: [0, 0.78, -0.07], hipsRot: [12, 0, 0], spine: [10, 0, 0], handR: [-0.12, 1.0, 0.24], handL: [0.12, 1.06, 0.27] } },
    {
      t: 0.4,
      pose: {
        hips: [0, 0.98, -0.07],
        hipsRot: [0, 0, 0],
        spine: [-4, 0, 0],
        head: [-10, 0, 0],
        footR: [-0.16, 0.11, -0.01],
        footL: [0.15, 0.11, -0.15],
        toeR: [0, -0.8, 0.7],
        toeL: [0, -0.8, 0.7],
        handR: [-0.13, 1.5, 0.28],
        palmR: [0, 1, 0.2],
        fingersR: [0.15, 0.4, -1],
        elbowR: [-0.2, -1, 0.15],
        handL: [0.05, 1.6, 0.32],
        palmL: [-1, 0, 0],
        fingersL: [0, 1, 0.3],
      },
    },
    {
      t: 0.52,
      pose: {
        hips: [0, 1.14, -0.1],
        hipsRot: [-6, 0, 0],
        spine: [-10, 0, 0],
        travel: [0, -0.02],
        footR: [-0.15, 0.2, -0.04],
        footL: [0.14, 0.18, -0.18],
        toeR: pointed,
        toeL: pointed,
        handR: [-0.12, 1.8, 0.1],
        palmR: [0, 1, 0.3],
        fingersR: [0.1, 0.3, -1],
        handL: [0.05, 1.9, 0.15],
      },
    },
    {
      t: 0.66,
      pose: {
        // Release at the top, leaning back, right knee up between shooter and defender.
        hips: [0, 1.3, -0.13],
        hipsRot: [-9, 0, 0],
        spine: [-16, 0, 0],
        head: [-16, 0, 0],
        travel: [0, -0.24],
        footR: [-0.14, 0.62, 0.06],
        kneeR: [0, 0.4, 1],
        footL: [0.14, 0.34, -0.38],
        handR: [-0.12, 2.06, 0.2],
        palmR: [0, 0.35, 1],
        fingersR: [0, 1, -0.25],
        elbowR: [-0.2, -0.3, -1],
        handL: [0.18, 1.86, 0.12],
        palmL: [-1, 0, 0.2],
      },
    },
    {
      t: 0.78,
      pose: {
        hips: [0, 1.26, -0.14],
        travel: [0, -0.43],
        footR: [-0.14, 0.55, -0.17],
        footL: [0.14, 0.3, -0.57],
        handR: [-0.12, 2.04, 0.28],
        palmR: [0, -0.55, -0.8],
        fingersR: [0, -0.8, 0.6],
        curlR: 0.1,
        handL: [0.22, 1.8, 0.14],
      },
    },
    {
      t: 1.0,
      pose: {
        hips: [0, 0.84, -0.1],
        hipsRot: [4, 0, 0],
        spine: [0, 0, 0],
        head: [-4, 0, 0],
        travel: [0, -0.7],
        footR: [-0.15, 0.086, -0.72],
        kneeR: [0, 0, 1],
        footL: [0.14, 0.086, -0.88],
        toeR: flat,
        toeL: flat,
        handR: [-0.2, 1.55, 0.34],
        elbowR: [-0.6, -1, -0.4],
        fingersR: [0, -0.9, 0.4],
        handL: [0.24, 1.35, 0.2],
      },
    },
    { t: 1.45, pose: { ...STAND, hips: [0, 0.9, -0.05], footR: [-0.15, 0.086, -0.72], footL: [0.14, 0.086, -0.88] } },
  ],
  ball: [
    [0, 'both'],
    [0.52, 'R'],
    [0.66, 'free'],
  ],
};

// ---- Floater: off the left foot in the lane, early one-handed high release ----------------
/** Speed a drive finish is keyed to run in at (m/s, model scale); the engine brings drivers to it. */
export const DRIVE_ENTRY = 4.5;

const floater: MoveDef = {
  keys: [
    {
      t: 0,
      travelVel: [0, DRIVE_ENTRY],
      pose: {
        ...STAND,
        // Running in: last dribble picked up at the right hip as the right foot lands.
        hips: [0, 0.9, -0.02],
        hipsRot: [12, 0, 0],
        spine: [10, 0, 0],
        head: [-4, 0, 0],
        footR: [-0.13, 0.086, 0.22],
        footL: [0.13, 0.3, 0.0], // swinging through under the hips
        toeL: pointed,
        handR: [-0.2, 1.02, 0.22],
        palmR: [0.5, 0.6, 0.3],
        fingersR: [0, 0.3, 1],
        handL: [0.0, 1.08, 0.3],
        palmL: [-1, 0, 0],
        fingersL: [0, 0.3, 1],
        curlR: 0.15,
        curlL: 0.15,
      },
    },
    {
      t: 0.15,
      pose: {
        // A long last stride: the left foot plants ahead and brakes, ball to the chest.
        hips: [0, 0.86, 0.04],
        travel: [0, 0.6],
        footR: [-0.13, 0.2, 0.5],
        toeR: pointed,
        footL: [0.13, 0.086, 0.9],
        toeL: flat,
        handR: [-0.12, 1.28, 0.3],
        handL: [0.06, 1.32, 0.34],
      },
    },
    {
      t: 0.3,
      pose: {
        // Take off: right knee drives up, ball comes up in the right hand.
        hips: [0, 1.08, 0.08],
        hipsRot: [4, 0, 0],
        spine: [2, 0, 0],
        head: [-12, 0, 0],
        travel: [0, 0.95],
        footR: [-0.13, 0.55, 1.25],
        kneeR: [0, 0.3, 1],
        footL: [0.13, 0.2, 0.9],
        toeL: pointed,
        handR: [-0.12, 1.72, 0.32],
        palmR: [0, 1, 0.2],
        fingersR: [0, 0.3, -1],
        elbowR: [-0.2, -1, 0.1],
        handL: [0.2, 1.55, 0.34],
      },
    },
    {
      t: 0.42,
      pose: {
        // Release on the way up: soft flick from high, off-arm out for protection.
        hips: [0, 1.22, 0.1],
        travel: [0, 1.21],
        footR: [-0.13, 0.62, 1.51],
        footL: [0.13, 0.32, 1.17],
        handR: [-0.1, 2.06, 0.42],
        palmR: [0, 0.45, 1],
        fingersR: [0, 1, -0.1],
        elbowR: [-0.2, -0.3, -1],
        handL: [0.32, 1.5, 0.3],
        palmL: [0, 0, 1],
        fingersL: [0.3, 0.6, 0.5],
      },
    },
    {
      t: 0.55,
      pose: {
        hips: [0, 1.24, 0.12],
        travel: [0, 1.48],
        footR: [-0.13, 0.6, 1.78],
        footL: [0.13, 0.3, 1.44],
        handR: [-0.1, 2.04, 0.5],
        palmR: [0, -0.5, -0.8],
        fingersR: [0, -0.8, 0.6],
        curlR: 0.1,
      },
    },
    {
      t: 0.8,
      pose: {
        hips: [0, 0.86, 0.14],
        hipsRot: [10, 0, 0],
        spine: [8, 0, 0],
        head: [-4, 0, 0],
        travel: [0, 1.95],
        footR: [-0.13, 0.086, 2.17],
        kneeR: [0, 0, 1],
        footL: [0.13, 0.086, 1.91],
        toeR: flat,
        toeL: flat,
        handR: [-0.26, 1.1, 0.22],
        elbowR: [-0.6, -1, -0.4],
        fingersR: [0, -0.9, 0.4],
        handL: [0.27, 1.05, 0.14],
        palmL: [-1, 0, 0],
      },
    },
    { t: 1.1, pose: { ...STAND, hips: [0, 0.9, -0.05], footR: [-0.13, 0.086, 2.17], footL: [0.13, 0.086, 1.91] } },
  ],
  ball: [
    [0, 'both'],
    [0.28, 'R'],
    [0.42, 'free'],
  ],
};

// ---- Layup: underhand finger roll off the left foot -----------------------------------------
// The ball is carried up on the upturned palm (back of the hand to the floor), the arm
// reaches up and out to the rim, and the ball rolls off the fingertips.
const layup: MoveDef = {
  keys: [
    { t: 0, travelVel: [0, DRIVE_ENTRY], pose: { ...floater.keys[0].pose } },
    { t: 0.15, pose: { ...floater.keys[1].pose } },
    {
      t: 0.3,
      pose: {
        // Take-off: right knee drives, ball scooped onto the right palm at the hip.
        hips: [0, 1.1, 0.1],
        hipsRot: [2, 0, 0],
        spine: [2, 0, 0],
        head: [-16, 0, 0],
        travel: [0, 0.95],
        footR: [-0.13, 0.64, 1.25],
        kneeR: [0, 0.4, 1],
        footL: [0.13, 0.22, 0.9],
        toeL: pointed,
        handR: [-0.16, 1.32, 0.42],
        palmR: [0, 1, 0],
        fingersR: [0, 0.15, 1],
        elbowR: [-0.3, -1, -0.2],
        curlR: 0.15,
        handL: [0.1, 1.42, 0.46],
        palmL: [-1, 0, 0],
        fingersL: [0, 0.3, 1],
      },
    },
    {
      t: 0.48,
      pose: {
        // Full reach: arm long, palm up under the ball, fingers pointing up at the rim.
        hips: [0, 1.36, 0.14],
        spine: [-6, 0, 0],
        head: [-26, 0, 0],
        travel: [0, 1.36],
        footR: [-0.13, 0.82, 1.62],
        footL: [0.13, 0.42, 1.3],
        handR: [-0.1, 2.0, 0.58],
        palmR: [0, 0.85, -0.5],
        fingersR: [0, 0.5, 0.85],
        elbowR: [-0.2, -1, -0.3],
        handL: [0.3, 1.55, 0.3],
        palmL: [0, 0, 1],
        fingersL: [0.3, 0.6, 0.5],
      },
    },
    {
      t: 0.6,
      pose: {
        // Fingertip roll: the fingers flick up, the palm still faces the sky.
        hips: [0, 1.34, 0.16],
        travel: [0, 1.62],
        footR: [-0.13, 0.8, 1.88],
        footL: [0.13, 0.4, 1.56],
        handR: [-0.1, 2.08, 0.6],
        palmR: [0, 0.4, -0.9],
        fingersR: [0, 0.9, 0.4],
        curlR: 0.05,
      },
    },
    { t: 0.86, pose: { ...floater.keys[5].pose, hips: [0, 0.84, 0.18], travel: [0, 2.2], footR: [-0.13, 0.086, 2.42], footL: [0.13, 0.086, 2.16] } },
    { t: 1.15, pose: { ...STAND, hips: [0, 0.9, -0.05], footR: [-0.13, 0.086, 2.42], footL: [0.13, 0.086, 2.16] } },
  ],
  ball: [
    [0, 'both'],
    [0.3, 'R'],
    [0.48, 'R'],
    [0.52, 'free'],
  ],
};

// ---- Dribble moves ---------------------------------------------------------------------------
// Low dribbling stance; the ball goes hand -> floor -> other hand. Floor points are in
// character space (ball centre 0.12 m off the floor). They end with the ball in the left hand.
const LOW: Partial<Pose> = {
  hips: [0, 0.8, -0.04],
  hipsRot: [12, 0, 0],
  spine: [18, 0, 0],
  head: [-14, 0, 0],
  footR: [-0.22, 0.086, 0.04],
  footL: [0.2, 0.086, -0.12],
  toeR: flat,
  toeL: flat,
  kneeR: [-0.2, 0, 1],
  kneeL: [0.2, 0, 1],
  handR: [-0.32, 0.78, 0.26],
  palmR: [0.2, -1, 0.1],
  fingersR: [0, -0.3, 1],
  elbowR: [-0.6, -0.3, -0.7],
  handL: [0.3, 0.88, 0.14],
  palmL: [-0.4, -0.2, 0.8],
  fingersL: [0.2, 0.5, 0.8],
  elbowL: [0.6, -0.5, -0.6],
  curlR: 0.15,
  curlL: 0.2,
};
const LOW_LEFT: Partial<Pose> = {
  hips: [0.06, 0.8, -0.02],
  hipsRot: [12, 8, 0],
  spine: [18, 6, 0],
  footR: [-0.16, 0.086, -0.12],
  footL: [0.3, 0.086, 0.1],
  handL: [0.34, 0.8, 0.28],
  palmL: [-0.2, -1, 0.1],
  fingersL: [0, -0.3, 1],
  elbowL: [0.6, -0.3, -0.7],
  handR: [-0.24, 0.9, 0.2],
  palmR: [0.4, -0.2, 0.8],
  fingersR: [-0.2, 0.5, 0.8],
  elbowR: [-0.6, -0.5, -0.6],
};

const crossover: MoveDef = {
  keys: [
    { t: 0, pose: { ...STAND, ...LOW } },
    { t: 0.14, pose: { hips: [-0.06, 0.78, -0.03], hipsRot: [12, -8, 0], handR: [-0.34, 0.86, 0.24] } },
    {
      t: 0.26,
      pose: {
        // Snap the ball down and across in front of the body.
        handR: [-0.14, 0.5, 0.36],
        palmR: [0.7, -0.7, 0],
        fingersR: [0.5, -0.5, 0.6],
        hips: [-0.02, 0.76, -0.02],
      },
    },
    {
      t: 0.38,
      pose: {
        handL: [0.2, 0.52, 0.36],
        palmL: [-0.6, -0.8, 0],
        fingersL: [-0.3, -0.5, 0.8],
        handR: [-0.28, 0.7, 0.22],
        // The right foot pushes off; the left is in the air, stepping out.
        travel: [0.2, 0.07],
        footL: [0.38, 0.16, 0.0],
      },
    },
    // Left foot lands wide; the right comes off the floor to follow.
    { t: 0.5, pose: { ...LOW_LEFT, hips: [0.1, 0.78, 0.0], travel: [0.4, 0.16], footL: [0.66, 0.086, 0.24], footR: [-0.04, 0.17, 0.06] } },
    { t: 0.66, pose: { travel: [0.46, 0.22], footR: [0.3, 0.086, 0.1] } },
    { t: 0.8, pose: { ...LOW_LEFT, travel: [0.48, 0.24], footR: [0.3, 0.086, 0.1], footL: [0.66, 0.086, 0.24] } },
  ],
  ball: [
    [0, 'R'],
    [0.2, 'R'],
    [0.32, [0.0, 0.12, 0.46]],
    [0.46, 'L'],
    [0.8, 'L'],
  ],
};

const betweenLegs: MoveDef = {
  keys: [
    { t: 0, pose: { ...STAND, ...LOW, footL: [0.2, 0.086, -0.02] } },
    // Left foot off the floor, stepping through.
    { t: 0.09, pose: { hips: [0, 0.75, 0.02], spine: [21, 0, 0], handR: [-0.27, 0.67, 0.28], travel: [-0.01, 0.06], footL: [0.21, 0.17, 0.3] } },
    {
      t: 0.18,
      pose: {
        // Left foot lands in a lunge; the ball is pushed down between the legs.
        travel: [-0.02, 0.2],
        footL: [0.2, 0.086, 0.62],
        footR: [-0.22, 0.086, 0.04],
        hips: [0, 0.7, 0.08],
        spine: [24, 0, 0],
        handR: [-0.22, 0.56, 0.3],
        palmR: [0.6, -0.8, -0.2],
        fingersR: [0.4, -0.7, -0.4],
      },
    },
    { t: 0.3, pose: { handR: [-0.2, 0.62, 0.16], handL: [0.26, 0.5, 0.1], palmL: [-0.6, -0.6, 0.4], fingersL: [-0.2, -0.6, 0.6] } },
    { t: 0.44, pose: { handL: [0.3, 0.6, 0.16], palmL: [-0.2, -1, 0.1] } },
    // Right foot comes up off the floor to square the stance.
    {
      t: 0.55,
      pose: {
        hips: [0.02, 0.73, 0.05],
        hipsRot: [12, 4, 0],
        spine: [21, 3, 0],
        handL: [0.32, 0.7, 0.22],
        handR: [-0.22, 0.76, 0.18],
        travel: [-0.01, 0.32],
        footR: [-0.19, 0.17, 0.17],
      },
    },
    { t: 0.66, pose: { ...LOW_LEFT, hips: [0.04, 0.76, 0.02], travel: [0, 0.42], footL: [0.2, 0.086, 0.62], footR: [-0.16, 0.086, 0.3] } },
    { t: 0.9, pose: { ...LOW_LEFT, travel: [0.02, 0.44], footL: [0.2, 0.086, 0.62], footR: [-0.16, 0.086, 0.3] } },
  ],
  ball: [
    [0, 'R'],
    [0.18, 'R'],
    [0.3, [0.02, 0.12, 0.18]],
    [0.42, 'L'],
    [0.9, 'L'],
  ],
};

const behindBack: MoveDef = {
  keys: [
    { t: 0, pose: { ...STAND, ...LOW } },
    {
      t: 0.18,
      pose: {
        // Pull the ball back past the right hip.
        handR: [-0.34, 0.8, -0.08],
        palmR: [0.3, -0.6, 0.7],
        fingersR: [0, -0.6, -0.8],
        elbowR: [-0.8, 0, -0.4],
        hipsRot: [12, 10, 0],
      },
    },
    {
      t: 0.32,
      pose: {
        // Wrap it behind the back towards the left side.
        handR: [-0.08, 0.72, -0.3],
        palmR: [1, -0.3, 0],
        fingersR: [0.3, -0.5, -0.8],
        elbowR: [-0.6, 0.2, -0.6],
        hipsRot: [12, 16, 0],
        spine: [16, 6, 0],
        // Right foot pushes, left foot in the air stepping out.
        travel: [0.12, 0.06],
        footL: [0.34, 0.16, 0.0],
      },
    },
    {
      t: 0.46,
      pose: {
        handR: [-0.22, 0.8, -0.1],
        handL: [0.36, 0.58, 0.02],
        palmL: [-0.3, -0.9, 0.2],
        fingersL: [0, -0.4, 0.9],
        travel: [0.26, 0.14],
        footL: [0.66, 0.086, 0.3],
      },
    },
    { t: 0.6, pose: { ...LOW_LEFT, hipsRot: [12, 4, 0], travel: [0.37, 0.2], footL: [0.66, 0.086, 0.3], footR: [0.16, 0.15, 0.13] } },
    { t: 0.7, pose: { travel: [0.4, 0.22], footR: [0.26, 0.086, 0.12] } },
    { t: 0.95, pose: { ...LOW_LEFT, travel: [0.42, 0.24], footL: [0.66, 0.086, 0.3], footR: [0.26, 0.086, 0.12] } },
  ],
  ball: [
    [0, 'R'],
    [0.32, 'R'],
    [0.44, [0.3, 0.12, -0.12]],
    [0.56, 'L'],
    [0.95, 'L'],
  ],
};

// ---- Dunk: two-foot gather, ball cocked behind the head, two-hand slam, hang on the rim ----
const dunk: MoveDef = {
  keys: [
    {
      t: 0,
      travelVel: [0, DRIVE_ENTRY],
      pose: {
        ...STAND,
        hips: [0, 0.92, 0.0],
        hipsRot: [12, 0, 0],
        spine: [10, 0, 0],
        footR: [-0.14, 0.086, 0.25],
        footL: [0.14, 0.2, -0.3],
        toeL: pointed,
        handR: [-0.13, 1.2, 0.28],
        palmR: [1, 0, 0],
        fingersR: [0, 0.4, 1],
        handL: [0.13, 1.2, 0.28],
        palmL: [-1, 0, 0],
        fingersL: [0, 0.4, 1],
        curlR: 0.15,
        curlL: 0.15,
      },
    },
    {
      t: 0.1,
      pose: {
        // Hop off the right foot into the two-foot plant.
        hips: [0, 0.82, -0.01],
        hipsRot: [17, 0, 0],
        spine: [13, 0, 0],
        head: [-7, 0, 0],
        handR: [-0.13, 1.03, 0.3],
        handL: [0.13, 1.03, 0.3],
        travel: [0, 0.42],
        footR: [-0.14, 0.18, 0.55],
        footL: [0.15, 0.16, 0.3],
      },
    },
    {
      t: 0.2,
      pose: {
        // Two-foot plant and load (the body has come over the right foot): ball down to the knees.
        hips: [0, 0.7, -0.02],
        hipsRot: [22, 0, 0],
        spine: [16, 0, 0],
        head: [-14, 0, 0],
        travel: [0, 0.75],
        footR: [-0.14, 0.086, 0.81],
        footL: [0.16, 0.086, 0.77],
        toeL: flat,
        handR: [-0.13, 0.85, 0.32],
        handL: [0.13, 0.85, 0.32],
      },
    },
    {
      t: 0.38,
      travelVel: [0, 2.4],
      pose: {
        // Explode: arms swing the ball up overhead.
        hips: [0, 1.22, 0.04],
        hipsRot: [0, 0, 0],
        spine: [-4, 0, 0],
        head: [-20, 0, 0],
        travel: [0, 0.95],
        footR: [-0.14, 0.24, 0.81],
        footL: [0.16, 0.22, 0.77],
        toeR: pointed,
        toeL: pointed,
        handR: [-0.12, 2.05, 0.18],
        fingersR: [0, 1, 0.2],
        handL: [0.12, 2.05, 0.18],
        fingersL: [0, 1, 0.2],
      },
    },
    {
      t: 0.54,
      pose: {
        // Apex: ball cocked behind the head, knees tucked.
        hips: [0, 1.62, 0.06],
        spine: [-12, 0, 0],
        head: [-16, 0, 0],
        travel: [0, 1.33],
        footR: [-0.16, 0.86, 1.15],
        footL: [0.16, 0.9, 1.11],
        kneeR: [0, 0.2, 1],
        kneeL: [0, 0.2, 1],
        handR: [-0.13, 2.5, -0.12],
        palmR: [1, 0, 0.3],
        fingersR: [0, 0.6, -0.8],
        elbowR: [-0.4, 0.3, 1],
        handL: [0.13, 2.5, -0.12],
        palmL: [-1, 0, 0.3],
        fingersL: [0, 0.6, -0.8],
        elbowL: [0.4, 0.3, 1],
      },
    },
    {
      t: 0.64,
      pose: {
        // Slam: arms come over the top at full stretch (aimed past what they reach, so the
        // IK straightens them), hands on top of the ball pushing it down.
        hips: [0, 1.6, 0.12],
        spine: [4, 0, 0],
        head: [-4, 0, 0],
        travel: [0, 1.55],
        footR: [-0.16, 0.82, 1.35],
        footL: [0.16, 0.84, 1.31],
        handR: [-0.12, 2.85, 0.3],
        palmR: [0.5, -0.7, 0.45],
        fingersR: [0, -0.3, 1],
        elbowR: [-0.6, -0.2, -0.4],
        handL: [0.12, 2.85, 0.3],
        palmL: [-0.5, -0.7, 0.45],
        fingersL: [0, -0.3, 1],
        elbowL: [0.6, -0.2, -0.4],
      },
    },
    {
      t: 0.76,
      pose: {
        // Hang on the rim for a beat.
        hips: [0, 1.46, 0.1],
        spine: [2, 0, 0],
        travel: [0, 1.68],
        footR: [-0.15, 0.56, 1.68],
        footL: [0.15, 0.58, 1.63],
        kneeR: [0, 0, 1],
        kneeL: [0, 0, 1],
        handR: [-0.17, 2.52, 0.48],
        palmR: [0, -1, 0],
        fingersR: [0, 0.2, 1],
        handL: [0.17, 2.52, 0.48],
        palmL: [0, -1, 0],
        fingersL: [0, 0.2, 1],
        curlR: 0.85,
        curlL: 0.85,
      },
    },
    { t: 0.9, pose: { hips: [0, 1.38, 0.08], travel: [0, 1.72], footR: [-0.15, 0.48, 1.72], footL: [0.15, 0.5, 1.67], handR: [-0.17, 2.46, 0.46], handL: [0.17, 2.46, 0.46] } },
    {
      t: 1.24, // let go at ~0.92, a 0.3 s drop to the floor
      pose: {
        hips: [0, 0.8, 0.02],
        hipsRot: [12, 0, 0],
        spine: [8, 0, 0],
        travel: [0, 1.75],
        footR: [-0.16, 0.086, 1.79],
        footL: [0.16, 0.086, 1.73],
        toeR: flat,
        toeL: flat,
        handR: [-0.26, 1.3, 0.2],
        palmR: [1, 0, 0],
        fingersR: [0, -0.3, 1],
        elbowR: [-0.5, -1, -0.3],
        handL: [0.26, 1.3, 0.2],
        palmL: [-1, 0, 0],
        fingersL: [0, -0.3, 1],
        elbowL: [0.5, -1, -0.3],
        curlR: 0.3,
        curlL: 0.3,
      },
    },
    { t: 1.58, pose: { ...STAND, hips: [0, 0.9, -0.05], footR: [-0.16, 0.086, 1.79], footL: [0.16, 0.086, 1.73] } },
  ],
  ball: [
    [0, 'both'],
    [0.64, 'free'],
  ],
};

// ---- Locomotion loops the library lacks: defensive slide and backpedal -----------------------
// Played as loops at the player's speed (the travel is uniform, so the planted feet stay put
// while the body moves at a steady speed). Low stance, feet never cross, hands out wide.
const GUARD: Partial<Pose> = {
  ...STAND,
  hips: [0, 0.78, -0.04],
  hipsRot: [10, 0, 0],
  spine: [12, 0, 0],
  head: [-10, 0, 0],
  kneeR: [-0.4, 0, 1],
  kneeL: [0.4, 0, 1],
  toeR: flat,
  toeL: flat,
  handR: [-0.44, 1.0, 0.16],
  palmR: [0.3, 0, 1],
  fingersR: [-0.4, 1, 0.2],
  elbowR: [-1, -0.5, -0.3],
  handL: [0.44, 1.0, 0.16],
  palmL: [-0.3, 0, 1],
  fingersL: [0.4, 1, 0.2],
  elbowL: [1, -0.5, -0.3],
  curlR: 0.15,
  curlL: 0.15,
};

/** Slide to the character's left: lead (left) foot steps out, trail foot closes; 0.5 m per 0.3 s. */
const SLIDE_V = 0.5 / 0.3;
const slideLeft: MoveDef = {
  keys: [
    { t: 0, travelVel: [SLIDE_V, 0], pose: { ...GUARD, footR: [-0.3, 0.086, -0.02], footL: [0.3, 0.086, -0.02] } },
    { t: 0.075, pose: { hips: [0, 0.77, -0.04], travel: [0.125, 0], footL: [0.52, 0.13, -0.02] } },
    { t: 0.15, pose: { hips: [0, 0.76, -0.04], travel: [0.25, 0], footL: [0.8, 0.086, -0.02] } },
    { t: 0.225, pose: { hips: [0, 0.77, -0.04], travel: [0.375, 0], footR: [-0.04, 0.12, -0.02] } },
    { t: 0.3, travelVel: [SLIDE_V, 0], pose: { hips: [0, 0.78, -0.04], travel: [0.5, 0], footR: [0.2, 0.086, -0.02], footL: [0.8, 0.086, -0.02] } },
  ],
  ball: [[0, 'free']],
};

/** Backpedal: quick short steps backwards, chest over the knees; 0.8 m per 0.5 s. */
const BACK_V = -0.8 / 0.5;
const GUARD_BACK: Partial<Pose> = { ...GUARD, hips: [0, 0.86, -0.02], hipsRot: [14, 0, 0], spine: [8, 0, 0] };
const backpedal: MoveDef = {
  keys: [
    { t: 0, travelVel: [0, BACK_V], pose: { ...GUARD_BACK, kneeR: [0, 0, 1], kneeL: [0, 0, 1], footR: [-0.13, 0.086, -0.2], footL: [0.13, 0.086, 0.2] } },
    { t: 0.125, pose: { travel: [0, -0.2], footL: [0.13, 0.16, -0.2] } },
    { t: 0.25, pose: { travel: [0, -0.4], footL: [0.13, 0.086, -0.6] } },
    { t: 0.375, pose: { travel: [0, -0.6], footR: [-0.13, 0.16, -0.6] } },
    { t: 0.5, travelVel: [0, BACK_V], pose: { travel: [0, -0.8], footR: [-0.13, 0.086, -1.0], footL: [0.13, 0.086, -0.6] } },
  ],
  ball: [[0, 'free']],
};

// ---- Individual moves ------------------------------------------------------------------------

/**
 * Stepback jumper: one dribble in, plant, hop back away from the defender with both feet,
 * gather in the air, land square and go into the jump shot.
 */
const STEPBACK_DZ = -0.7;
const stepback: MoveDef = {
  keys: [
    {
      t: 0,
      travelVel: [0, 1.2],
      pose: { ...STAND, ...LOW, footR: [-0.16, 0.086, 0.1], footL: [0.15, 0.086, -0.04] },
    },
    // Plant and load into the floor.
    { t: 0.08, pose: { travel: [0, 0.07], hips: [0, 0.8, 0.0], hipsRot: [14, 0, 0], handR: [-0.2, 0.85, 0.3] } },
    {
      t: 0.22,
      // Hop back, both feet off the floor (leading the way back), ball gathered into both hands.
      pose: {
        travel: [0, -0.28],
        hips: [0, 0.92, -0.08],
        hipsRot: [4, 0, 0],
        spine: [8, 0, 0],
        head: [-8, 0, 0],
        footR: [-0.16, 0.22, -0.5],
        footL: [0.15, 0.21, -0.66],
        handR: [-0.13, 1.0, 0.22],
        palmR: [0.3, 0.8, 0.3],
        fingersR: [0.2, 0.2, 1],
        handL: [0.12, 1.06, 0.25],
        palmL: [-1, 0.1, 0],
        fingersL: [0, 0.4, 1],
      },
    },
    // Land square and rise: the jump shot from its gather, a step back.
    ...shiftKeys(jumper.keys, 0.36, STEPBACK_DZ).map((k, i) => (i === 0 ? { ...k, pose: { ...k.pose, travel: [0, STEPBACK_DZ + 0.1] as [number, number] } } : k)),
  ],
  ball: [[0, 'R'], [0.16, 'both'], ...jumper.ball.slice(1).map(([t, h]) => [t + 0.36, h] as [number, BallHold])],
};

/**
 * Euro step: the first gather step goes one way (right), the second plants the other way
 * (left) round the defender, and the layup goes up off that foot.
 */
const EURO_X: Record<number, number> = { 0: 0, 0.15: 0.05, 0.3: 0.3, 0.48: 0.42, 0.6: 0.47, 0.86: 0.5, 1.15: 0.5 };
const eurostep: MoveDef = {
  keys: (() => {
    let tz = 0;
    return layup.keys.map((k) => {
      const pose: Partial<Pose> = { ...k.pose };
      const tx = EURO_X[k.t] ?? 0.5;
      if (k.pose.travel) tz = k.pose.travel[1];
      pose.travel = [tx, tz];
      const R = k.pose.footR!;
      const L = k.pose.footL!;
      if (k.t === 0) {
        pose.footR = [-0.32, R[1], R[2]]; // first step out to the right
        pose.footL = [L[0], L[1], L[2]];
      } else if (k.t === 0.15 || k.t === 0.3) {
        pose.footL = [0.33, L[1], L[2]]; // second step planted to the left, take-off foot
        pose.footR = [R[0] + tx, R[1], R[2]];
      } else {
        pose.footR = [R[0] + tx, R[1], R[2]];
        pose.footL = [L[0] + tx, L[1], L[2]];
      }
      // Lean into the second step.
      if (k.t === 0.15) pose.hipsRot = [12, 0, -8];
      if (k.t === 0.3) pose.hipsRot = [2, 0, -4];
      return { t: k.t, pose, ...(k.t === 0 ? { travelVel: [-0.8, DRIVE_ENTRY] as [number, number] } : {}) };
    });
  })(),
  ball: layup.ball,
};

/**
 * Hesitation: on the move, rise up as if to pull up (eyes to the rim, ball high), pound one
 * dribble, then burst past the defender with the same hand.
 */
const hesitation: MoveDef = {
  keys: [
    { t: 0, travelVel: [0, 1.2], pose: { ...STAND, ...LOW } },
    { t: 0.12, pose: { travel: [0, 0.12], hips: [0, 0.88, -0.04], hipsRot: [4, 0, 0], spine: [6, 0, 0], head: [-22, 0, 0], handR: [-0.3, 0.98, 0.3] } },
    { t: 0.24, pose: { travel: [0, 0.16], handR: [-0.3, 0.55, 0.42] } },
    { t: 0.34, pose: { travel: [0, 0.18], hips: [0, 0.78, -0.02], hipsRot: [16, 0, 0], spine: [20, 0, 0], head: [-10, 0, 0], handR: [-0.3, 0.75, 0.4] } },
    { t: 0.46, pose: { travel: [0, 0.4], footL: [0.2, 0.15, 0.25], handR: [-0.32, 0.8, 0.36] } },
    { t: 0.58, pose: { travel: [0, 0.72], footL: [0.2, 0.086, 0.62], footR: [-0.22, 0.2, 0.78] } },
    {
      t: 0.72,
      travelVel: [0, 3.0],
      pose: { travel: [0, 1.0], hips: [0, 0.82, 0.02], hipsRot: [14, 0, 0], spine: [16, 0, 0], head: [-12, 0, 0], footR: [-0.22, 0.086, 1.0], footL: [0.2, 0.086, 0.62] },
    },
  ],
  ball: [
    [0, 'R'],
    [0.2, 'R'],
    [0.3, [-0.3, 0.12, 0.5]],
    [0.4, 'R'],
    [0.72, 'R'],
  ],
};

/**
 * Jab step from triple threat: the right foot jabs at the defender, shoulders and ball go
 * with it as if to drive, then the foot comes back. The ball never leaves the hip.
 */
const jab: MoveDef = {
  keys: [
    { t: 0, pose: { ...jumper.keys[0].pose } },
    { t: 0.1, pose: { hips: [0, 0.84, 0.0], hipsRot: [18, 0, 0], spine: [14, 0, 0], head: [-10, 0, 0], footR: [-0.18, 0.14, 0.15] } },
    { t: 0.2, pose: { hips: [0, 0.8, 0.08], footR: [-0.2, 0.086, 0.34], handR: [-0.24, 0.92, 0.24], handL: [0.0, 0.98, 0.26] } },
    { t: 0.36, pose: { hips: [0, 0.84, 0.0], footR: [-0.18, 0.14, 0.15] } },
    { t: 0.5, pose: { ...jumper.keys[0].pose } },
  ],
  ball: [[0, 'both']],
};

/** Pump fake: from triple threat the ball goes up like a shot, heels stay down, back to the hip. */
const pumpfake: MoveDef = {
  keys: [
    { t: 0, pose: { ...jumper.keys[0].pose } },
    { t: 0.15, pose: { hips: [0, 0.8, -0.08], hipsRot: [14, 0, 0], spine: [10, 0, 0], handR: [-0.12, 0.98, 0.24], handL: [0.12, 1.05, 0.27] } },
    {
      t: 0.32,
      pose: {
        hips: [0, 0.92, -0.05],
        hipsRot: [4, 0, 0],
        spine: [2, 0, 0],
        head: [-14, 0, 0],
        handR: [-0.13, 1.6, 0.26],
        palmR: [0, 1, 0.2],
        fingersR: [0.15, 0.4, -1],
        elbowR: [-0.2, -1, 0.15],
        handL: [0.06, 1.68, 0.3],
        palmL: [-1, 0, 0],
        fingersL: [0, 1, 0.3],
      },
    },
    {
      t: 0.5,
      pose: {
        // Back down, ball to the hip, loaded to go.
        hips: [0, 0.82, -0.06],
        hipsRot: [14, 0, 0],
        spine: [12, 0, 0],
        head: [-6, 0, 0],
        handR: [-0.2, 0.98, 0.22],
        palmR: [0.3, 0.8, 0.3],
        fingersR: [0.2, 0.2, 1],
        elbowR: [-0.5, -1, -0.6],
        handL: [0.08, 1.04, 0.25],
        palmL: [-1, 0.1, 0],
        fingersL: [0, 0.4, 1],
      },
    },
    { t: 0.65, pose: {} },
  ],
  ball: [[0, 'both']],
};

// ---- Post moves: start with the back to the basket (turned 180), end facing a new way ----------

/**
 * Hook shot (right hand): step the left foot across towards the middle, turn the left
 * shoulder to the rim, go up off the left foot with the right knee, and sweep the ball up
 * over the head on a straight arm, released at the top.
 */
const hook: MoveDef = (() => {
  const R0 = floorAt(POST.footR, 180, [0, 0]);
  const Lplant = floorAt([0.2, 0.086, 0.05], 270, [-0.2, 0.1]);
  const up = (y: number): V3 => [Lplant[0], y, Lplant[2]];
  return {
    keys: [
      turned(0, 180, [0, 0], POST),
      // Left foot steps across (in the air), turning; right foot is the pivot.
      turned(0.2, 225, [-0.1, 0.05], { ...POST, footL: [0.22, 0.16, 0.15], handR: [-0.2, 1.2, 0.2], handL: [0.08, 1.2, 0.22] }, { R: R0 }),
      // Left foot down, shoulder to the rim, ball to the right hand at the side.
      turned(
        0.35,
        260,
        [-0.2, 0.1],
        { ...POST, hips: [0, 0.84, -0.02], handR: [-0.3, 1.25, 0.08], palmR: [0.3, 1, 0], fingersR: [0, 0.3, 1], handL: [0.12, 1.3, 0.2] },
        { R: R0, L: Lplant },
      ),
      // Up off the left foot, right knee driving, the arm sweeping up and over.
      turned(
        0.5,
        270,
        [-0.4, 0.2],
        {
          ...POST,
          hips: [0, 1.08, 0],
          hipsRot: [2, 0, -6],
          spine: [0, 0, -6],
          head: [-12, 25, 0],
          handR: [-0.42, 1.85, -0.02],
          palmR: [0.6, 0.8, 0],
          fingersR: [-0.3, 1, 0],
          elbowR: [-1, 0, -0.3],
          handL: [0.42, 1.45, 0.12],
          palmL: [1, 0, 0.2],
          fingersL: [0.3, 0.8, 0.3],
          footR: [-0.15, 0.5, 0.25],
          kneeR: [0, 0.3, 1],
          toeL: pointed,
        },
        { L: up(0.2) },
      ),
      // Release at the top, arm straight over the head, wrist towards the rim.
      turned(
        0.62,
        270,
        [-0.45, 0.22],
        {
          ...POST,
          hips: [0, 1.22, 0],
          hipsRot: [0, 0, -8],
          spine: [0, 0, -8],
          head: [-14, 30, 0],
          handR: [-0.06, 2.3, 0.0],
          palmR: [1, 0.3, 0],
          fingersR: [0.3, 1, 0],
          elbowR: [-1, 0.2, -0.2],
          handL: [0.45, 1.45, 0.1],
          palmL: [1, 0, 0.2],
          fingersL: [0.3, 0.8, 0.3],
          footR: [-0.15, 0.6, 0.25],
          footL: [0.18, 0.3, 0.05],
          kneeR: [0, 0.3, 1],
          toeL: pointed,
          toeR: pointed,
        },
      ),
      turned(
        0.75,
        270,
        [-0.48, 0.24],
        {
          ...POST,
          hips: [0, 1.18, 0],
          hipsRot: [0, 0, -6],
          spine: [0, 0, -6],
          head: [-10, 25, 0],
          handR: [0.12, 2.22, 0.0],
          palmR: [0.6, -0.6, 0],
          fingersR: [1, -0.2, 0],
          elbowR: [-1, 0.2, -0.2],
          handL: [0.42, 1.4, 0.1],
          palmL: [1, 0, 0.2],
          fingersL: [0.3, 0.8, 0.3],
          footR: [-0.15, 0.45, 0.2],
          footL: [0.18, 0.25, 0.05],
          kneeR: [0, 0.3, 1],
          toeL: pointed,
          toeR: pointed,
        },
      ),
      // Land on both feet, still side-on.
      turned(1.0, 270, [-0.5, 0.25], { ...POST, hips: [0, 0.86, -0.02], footR: [-0.18, 0.086, 0], footL: [0.18, 0.086, 0], handR: [-0.24, 1.2, 0.1], handL: [0.24, 1.2, 0.1] }),
      turned(1.3, 270, [-0.5, 0.25], { ...POST, hips: [0, 0.9, -0.04], hipsRot: [6, 0, 0], spine: [4, 0, 0], head: [0, 0, 0], footR: [-0.18, 0.086, 0], footL: [0.18, 0.086, 0], handR: [-0.26, 1.0, 0.04], handL: [0.26, 1.0, 0.04], fingersR: [0, -1, 0.1], fingersL: [0, -1, 0.1], palmR: [1, 0, 0], palmL: [-1, 0, 0] }),
    ],
    ball: [
      [0, 'both'],
      [0.35, 'R'],
      [0.62, 'free'],
    ],
  };
})();

/**
 * Drop step: pivot on the left foot and drop the right foot back round the defender,
 * towards the rim; bring the left through into a two-foot stop, then power up with both
 * hands.
 */
const dropstep: MoveDef = (() => {
  const L0 = floorAt(POST.footL, 180, [0, 0]);
  const Rdrop = floorAt([-0.22, 0.086, 0.2], 330, [0.06, 0.34]);
  const R0 = floorAt(POST.footR, 180, [0, 0]);
  // On the way round: most of the way there, off the floor.
  const Rswing: V3 = [R0[0] + (Rdrop[0] - R0[0]) * 0.7, 0.2, R0[2] + (Rdrop[2] - R0[2]) * 0.7];
  const Lstop = floorAt([0.18, 0.086, 0.02], 360, [0.15, 0.7]);
  const Rstop = Rdrop;
  // The left foot comes through off the floor, most of the way to its spot.
  const Lthrough: V3 = [L0[0] + (Lstop[0] - L0[0]) * 0.85, 0.22, L0[2] + (Lstop[2] - L0[2]) * 0.85];
  return {
    keys: [
      turned(0, 180, [0, 0], POST),
      // Right foot lifts and swings round, pivoting on the left.
      turned(0.22, 260, [0.06, 0.18], { ...POST, hips: [0, 0.8, 0], handR: [-0.13, 1.1, 0.28], handL: [0.13, 1.1, 0.28] }, { L: L0, R: Rswing }),
      // Right foot down past the defender, nearly facing the rim.
      // (the pivot heel peels up as the body comes round over the dropped foot)
      turned(0.4, 330, [0.06, 0.34], { ...POST, hips: [0, 0.78, 0.02], handR: [-0.13, 1.05, 0.3], handL: [0.13, 1.05, 0.3], toeL: pointed }, { L: [L0[0], 0.13, L0[2]], R: Rdrop }),
      // Left foot comes through...
      turned(0.5, 350, [0.12, 0.58], { ...POST, hips: [0, 0.76, 0.02] }, { R: Rstop, L: Lthrough }),
      // ...into a two-foot stop, loaded, ball down low and strong.
      turned(
        0.6,
        360,
        [0.15, 0.7],
        { ...POST, hips: [0, 0.72, 0.0], hipsRot: [22, 0, 0], spine: [14, 0, 0], head: [-14, 0, 0], handR: [-0.13, 0.95, 0.3], handL: [0.13, 0.95, 0.3] },
        { R: Rstop, L: Lstop },
      ),
      // Power up off both feet, both hands to the rim.
      turned(
        0.76,
        360,
        [0.15, 0.82],
        {
          ...POST,
          hips: [0, 1.12, 0.04],
          hipsRot: [0, 0, 0],
          spine: [-4, 0, 0],
          head: [-22, 0, 0],
          handR: [-0.12, 2.15, 0.35],
          handL: [0.12, 2.15, 0.35],
          palmR: [1, 0, 0],
          palmL: [-1, 0, 0],
          fingersR: [0, 1, 0.3],
          fingersL: [0, 1, 0.3],
          elbowR: [-0.5, -1, -0.3],
          elbowL: [0.5, -1, -0.3],
          footR: [-0.16, 0.3, 0.05],
          footL: [0.16, 0.3, 0.0],
          toeR: pointed,
          toeL: pointed,
        },
      ),
      turned(
        0.86,
        360,
        [0.15, 0.88],
        {
          ...POST,
          hips: [0, 1.3, 0.06],
          hipsRot: [0, 0, 0],
          spine: [-4, 0, 0],
          head: [-24, 0, 0],
          handR: [-0.1, 2.32, 0.42],
          handL: [0.1, 2.32, 0.42],
          palmR: [1, 0.2, 0.3],
          palmL: [-1, 0.2, 0.3],
          fingersR: [0, 1, 0.4],
          fingersL: [0, 1, 0.4],
          elbowR: [-0.5, -1, -0.3],
          elbowL: [0.5, -1, -0.3],
          footR: [-0.16, 0.36, 0.05],
          footL: [0.16, 0.36, 0.0],
          toeR: pointed,
          toeL: pointed,
        },
      ),
      turned(1.15, 360, [0.15, 0.95], { ...POST, hips: [0, 0.84, 0.0], hipsRot: [10, 0, 0], spine: [6, 0, 0], footR: [-0.16, 0.086, 0.02], footL: [0.16, 0.086, -0.02], handR: [-0.24, 1.25, 0.2], handL: [0.24, 1.25, 0.2] }),
      turned(1.45, 360, [0.15, 0.95], { ...POST, hips: [0, 0.9, -0.04], hipsRot: [6, 0, 0], spine: [4, 0, 0], head: [0, 0, 0], footR: [-0.16, 0.086, 0.02], footL: [0.16, 0.086, -0.02], handR: [-0.26, 1.0, 0.04], handL: [0.26, 1.0, 0.04], fingersR: [0, -1, 0.1], fingersL: [0, -1, 0.1], palmR: [1, 0, 0], palmL: [-1, 0, 0] }),
    ],
    ball: [
      [0, 'both'],
      [0.84, 'free'],
    ],
  };
})();

/** Turnaround jumper: pivot on the left foot to face the rim, square up and rise. */
const turnaround: MoveDef = (() => {
  // Turning the other way round (-180 to 0) so it runs straight into the jump shot's keys.
  const L0 = floorAt(POST.footL, -180, [0, 0]);
  const sq = jumper.keys[0].pose;
  // Square stance at the end with the left foot still on its spot: the body has moved.
  const dx = L0[0] - sq.footL![0];
  const dz = L0[2] - sq.footL![2];
  return {
    keys: [
      turned(0, -180, [0, 0], POST),
      turned(0.15, -100, [dx * 0.5, dz * 0.5], { ...POST, footR: [-0.25, 0.17, 0.12], hips: [0, 0.84, -0.04] }, { L: L0 }),
      ...shiftKeys(jumper.keys, 0.32, dz, dx).map((k, i) => (i === 0 ? { ...k, pose: { ...k.pose, footL: L0 } } : k)),
    ],
    ball: [[0, 'both'], ...jumper.ball.slice(1).map(([t, h]) => [t + 0.32, h] as [number, BallHold])],
  };
})();

// ---- Mirroring: left-handed versions of the dribble moves ------------------------------------
type V = [number, number, number];
const flipX = (v: V): V => [-v[0], v[1], v[2]];
const flipRot = (v: V): V => [v[0], -v[1], -v[2]]; // pitch stays; yaw and roll reverse
/** The same pose reflected across the character's midline (left and right swapped). */
export function mirrorPose(p: Partial<Pose>): Partial<Pose> {
  const o: Partial<Pose> = {};
  const vecs = (r: keyof Pose, l: keyof Pose) => {
    if (p[r] !== undefined) (o as Record<string, unknown>)[l] = flipX(p[r] as V);
    if (p[l] !== undefined) (o as Record<string, unknown>)[r] = flipX(p[l] as V);
  };
  if (p.hips) o.hips = flipX(p.hips);
  if (p.hipsRot) o.hipsRot = flipRot(p.hipsRot);
  if (p.spine) o.spine = flipRot(p.spine);
  if (p.head) o.head = flipRot(p.head);
  vecs('handR', 'handL');
  vecs('elbowR', 'elbowL');
  vecs('fingersR', 'fingersL');
  vecs('palmR', 'palmL');
  vecs('footR', 'footL');
  vecs('kneeR', 'kneeL');
  vecs('toeR', 'toeL');
  if (p.travel) o.travel = [-p.travel[0], p.travel[1]];
  if (p.curlR !== undefined) o.curlL = p.curlR;
  if (p.curlL !== undefined) o.curlR = p.curlL;
  return o;
}
function mirrorHold(h: BallHold): BallHold {
  if (Array.isArray(h)) return flipX(h);
  return h === 'R' ? 'L' : h === 'L' ? 'R' : h;
}
export function mirrorMove(m: MoveDef): MoveDef {
  return {
    keys: m.keys.map((k) => ({ t: k.t, pose: mirrorPose(k.pose), ...(k.travelVel ? { travelVel: [-k.travelVel[0], k.travelVel[1]] as [number, number] } : {}) })),
    ball: m.ball.map(([t, h]) => [t, mirrorHold(h)]),
  };
}

export const MOVE_CLIPS = {
  jumper,
  pullup,
  freethrow,
  fadeaway,
  floater,
  layup,
  dunk,
  crossover,
  betweenLegs,
  behindBack,
  crossoverL: mirrorMove(crossover),
  betweenLegsL: mirrorMove(betweenLegs),
  behindBackL: mirrorMove(behindBack),
  stepback,
  eurostep,
  hesitation,
  hesitationL: mirrorMove(hesitation),
  pumpfake,
  jab,
  // Finishing with the left hand on the left side of the rim (off the right foot).
  layupL: mirrorMove(layup),
  eurostepL: mirrorMove(eurostep),
  hook,
  hookL: mirrorMove(hook),
  dropstep,
  dropstepL: mirrorMove(dropstep),
  turnaround,
  turnaroundL: mirrorMove(turnaround),
} as const;

/** The way a move leaves the body turned relative to where it started (degrees, left +). */
export function endYaw(m: MoveName): number {
  const ks = MOVE_CLIPS[m].keys;
  let y = 0;
  for (const k of ks) if (k.pose.hipsRot) y = k.pose.hipsRot[1];
  return y;
}
/** Post moves start with the back to the basket (the clip turns the body round). */
export const POST_MOVES = new Set<string>(['hook', 'hookL', 'dropstep', 'dropstepL', 'turnaround', 'turnaroundL']);
export type MoveName = keyof typeof MOVE_CLIPS;

/** Locomotion loops (not moves): name -> clip keys and the ground speed they are keyed at (m/s, model scale). */
export const LOCO_LOOPS = {
  Slide_L_Loop: { def: slideLeft, speed: SLIDE_V },
  Slide_R_Loop: { def: mirrorMove(slideLeft), speed: SLIDE_V },
  Backpedal_Loop: { def: backpedal, speed: -BACK_V },
} as const;
export type LocoLoop = keyof typeof LOCO_LOOPS;

/** Dribble moves as authored (right hand to left); each has a mirrored "...L" twin. */
export const DRIBBLE_MOVES = ['crossover', 'betweenLegs', 'behindBack', 'hesitation'] as const;
export type DribbleMove = (typeof DRIBBLE_MOVES)[number];
export const isDribbleMove = (m: string): boolean => (DRIBBLE_MOVES as readonly string[]).includes(m.replace(/L$/, ''));
/** The version of a dribble move that starts in the given hand (1 right, -1 left). */
export const dribbleFor = (m: DribbleMove, hand: 1 | -1): MoveName => (hand > 0 ? m : (`${m}L` as MoveName));
/** Forward speed (m/s, model scale) a move is keyed to start at: drive finishes run in. */
export const entrySpeed = (m: MoveName): number => MOVE_CLIPS[m].keys[0].travelVel?.[1] ?? 0;
/** Which hand holds the ball at the end of a move (1 right, -1 left). */
export function endHand(m: MoveName): 1 | -1 {
  const last = MOVE_CLIPS[m].ball[MOVE_CLIPS[m].ball.length - 1][1];
  return last === 'L' ? -1 : 1;
}
