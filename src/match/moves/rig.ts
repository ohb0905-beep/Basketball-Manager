// SPIKE: pose authoring for the Quaternius humanoid. A pose is written in character space
// (model scale, 1.81 m tall, feet on y=0, facing +Z, the character's right hand on -X):
// pelvis position and lean, spine and head angles, and IK targets for hands and feet.
// The solver turns it into local bone rotations; bakeClip samples keyed poses into an
// ordinary THREE.AnimationClip.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type Vec = [number, number, number];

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
  /** Direction the elbow points (IK pole). Default: down and back. */
  elbowR?: Vec;
  elbowL?: Vec;
  /** Direction the fingers point. Default: along the forearm. */
  fingersR?: Vec;
  fingersL?: Vec;
  /** Palm normal. Default: facing the body's midline. */
  palmR?: Vec;
  palmL?: Vec;
  /** 0 = flat hand, 1 = fist. Default 0.25 (relaxed). */
  curlR?: number;
  curlL?: number;
  /** Ankle positions (foot bone). Standing: [-0.11, 0.086, -0.09] for the right. */
  footR: Vec;
  footL: Vec;
  kneeR?: Vec;
  kneeL?: Vec;
  /** Direction from ankle to ball of the foot. Default: forward and down to the floor. */
  toeR?: Vec;
  toeL?: Vec;
};

const v = (a: Vec) => new THREE.Vector3(a[0], a[1], a[2]);
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(-1, 0, 0); // the character's right

function frameQuat(p: THREE.Vector3, s: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  const x = p.clone().normalize();
  const y = s.clone().sub(x.clone().multiplyScalar(s.dot(x))).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

function eulerDeg(a: Vec | undefined, frac = 1): THREE.Quaternion {
  if (!a) return new THREE.Quaternion();
  const d = THREE.MathUtils.DEG2RAD * frac;
  // pitch about the character's left-right axis (forward lean: +), yaw about up, roll about forward.
  const qp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a[0] * d);
  const qy = new THREE.Quaternion().setFromAxisAngle(UP, a[1] * d);
  const qr = new THREE.Quaternion().setFromAxisAngle(FWD, a[2] * d);
  return qy.multiply(qp).multiply(qr);
}

type Rest = { local: THREE.Quaternion; pos: THREE.Vector3; world: THREE.Quaternion; wpos: THREE.Vector3 };

/** A posable copy of the skeleton plus its rest pose. */
export class Rig {
  readonly root: THREE.Object3D;
  readonly bones: Record<string, THREE.Bone> = {};
  private readonly rest: Record<string, Rest> = {};
  /** Rest-pose reference frames (primary = towards the child joint, secondary as noted). */
  private readonly frames: Record<string, { p: THREE.Vector3; s: THREE.Vector3 }> = {};

  constructor(template: THREE.Object3D) {
    this.root = SkeletonUtils.clone(template);
    this.root.updateMatrixWorld(true);
    this.root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const b = o as THREE.Bone;
      this.bones[b.name] = b;
      this.rest[b.name] = {
        local: b.quaternion.clone(),
        pos: b.position.clone(),
        world: b.getWorldQuaternion(new THREE.Quaternion()),
        wpos: b.getWorldPosition(new THREE.Vector3()),
      };
    });
    const dir = (a: string, b: string) => this.rest[b].wpos.clone().sub(this.rest[a].wpos).normalize();
    for (const s of ['l', 'r']) {
      // Arms in the T-pose are palm-down: the elbow flexes forward, the palm faces down.
      this.frames[`upperarm_${s}`] = { p: dir(`upperarm_${s}`, `lowerarm_${s}`), s: FWD.clone() };
      this.frames[`lowerarm_${s}`] = { p: dir(`lowerarm_${s}`, `hand_${s}`), s: FWD.clone() };
      this.frames[`hand_${s}`] = { p: dir(`hand_${s}`, `middle_01_${s}`), s: new THREE.Vector3(0, -1, 0) };
      // Legs: the knee flexes backward.
      this.frames[`thigh_${s}`] = { p: dir(`thigh_${s}`, `calf_${s}`), s: new THREE.Vector3(0, 0, -1) };
      this.frames[`calf_${s}`] = { p: dir(`calf_${s}`, `foot_${s}`), s: new THREE.Vector3(0, 0, -1) };
      this.frames[`foot_${s}`] = { p: dir(`foot_${s}`, `ball_${s}`), s: UP.clone() };
    }
  }

  boneLength(a: string, b: string): number {
    return this.rest[a].wpos.distanceTo(this.rest[b].wpos);
  }

  /** Sets a bone's world orientation to `world` (keeps the parent as it is). */
  private setWorld(name: string, world: THREE.Quaternion) {
    const b = this.bones[name];
    const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(world));
    b.updateMatrixWorld(true);
  }

  /** Orient a limb bone so its primary axis is p and secondary axis is s (world). */
  private orient(name: string, p: THREE.Vector3, s: THREE.Vector3) {
    const f = this.frames[name];
    const q = frameQuat(p, s).multiply(frameQuat(f.p, f.s).invert());
    this.setWorld(name, q.multiply(this.rest[name].world.clone()));
  }

  private wpos(name: string) {
    return this.bones[name].getWorldPosition(new THREE.Vector3());
  }

  /** Two-bone IK: root joint `a`, middle `b`, end `c`; pole = direction the middle joint points. */
  private limb(a: string, b: string, c: string, target: THREE.Vector3, pole: THREE.Vector3) {
    const la = this.boneLength(a, b);
    const lb = this.boneLength(b, c);
    const s = this.wpos(a);
    const toT = target.clone().sub(s);
    const d = THREE.MathUtils.clamp(toT.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
    const u = toT.normalize();
    const cosA = THREE.MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
    const perp = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u)));
    if (perp.lengthSq() < 1e-8) perp.copy(Math.abs(u.y) < 0.9 ? UP : FWD).sub(u.clone().multiplyScalar(u.dot(Math.abs(u.y) < 0.9 ? UP : FWD)));
    perp.normalize();
    const elbow = s.clone().addScaledVector(u, la * cosA).addScaledVector(perp, la * Math.sqrt(1 - cosA * cosA));
    const end = s.clone().addScaledVector(u, d);
    const pu = elbow.clone().sub(s).normalize();
    const pf = end.clone().sub(elbow).normalize();
    // Secondary axes: the direction the next segment bends towards (see frames above).
    let su = pf.clone().sub(pu.clone().multiplyScalar(pf.dot(pu)));
    if (su.lengthSq() < 1e-6) su = perp.clone().negate();
    let sf = pu.clone().negate().sub(pf.clone().multiplyScalar(-pu.dot(pf)));
    if (sf.lengthSq() < 1e-6) sf = su.clone();
    this.orient(a, pu, su.normalize());
    this.orient(b, pf, sf.normalize());
  }

  private curl(side: 'l' | 'r', amount: number) {
    const hand = this.bones[`hand_${side}`];
    const hq = hand.getWorldQuaternion(new THREE.Quaternion());
    const f = this.frames[`hand_${side}`];
    const rel = hq.clone().multiply(this.rest[`hand_${side}`].world.clone().invert());
    const p = f.p.clone().applyQuaternion(rel);
    const n = f.s.clone().applyQuaternion(rel);
    const axis = new THREE.Vector3().crossVectors(p, n).normalize();
    for (const finger of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
      const ang = (finger === 'thumb' ? 0.35 : 0.55 + (finger === 'pinky' ? 0.1 : 0)) * amount * Math.PI * 0.5;
      for (const j of ['01', '02', '03']) {
        const name = `${finger}_${j}_${side}`;
        const b = this.bones[name];
        if (!b) continue;
        const w = b.getWorldQuaternion(new THREE.Quaternion());
        const q = new THREE.Quaternion().setFromAxisAngle(axis, ang * (j === '01' ? 0.8 : 1)).multiply(w);
        this.setWorld(name, q);
      }
    }
  }

  solve(pose: Pose) {
    for (const [name, r] of Object.entries(this.rest)) {
      this.bones[name].quaternion.copy(r.local);
      this.bones[name].position.copy(r.pos);
    }
    this.root.updateMatrixWorld(true);

    // Pelvis.
    const hipsQ = eulerDeg(pose.hipsRot);
    const pelvis = this.bones.pelvis;
    pelvis.position.copy(pelvis.parent!.worldToLocal(v(pose.hips)));
    this.setWorld('pelvis', hipsQ.clone().multiply(this.rest.pelvis.world.clone()));

    // Spine, then neck/head, clavicles follow the chest.
    const parts = ['spine_01', 'spine_02', 'spine_03'];
    parts.forEach((name, i) => {
      const q = hipsQ.clone().multiply(eulerDeg(pose.spine, (i + 1) / parts.length));
      this.setWorld(name, q.multiply(this.rest[name].world.clone()));
    });
    const chest = hipsQ.clone().multiply(eulerDeg(pose.spine));
    this.setWorld('neck_01', chest.clone().multiply(eulerDeg(pose.head, 0.4)).multiply(this.rest.neck_01.world.clone()));
    this.setWorld('Head', chest.clone().multiply(eulerDeg(pose.head)).multiply(this.rest.Head.world.clone()));
    for (const s of ['l', 'r']) this.setWorld(`clavicle_${s}`, chest.clone().multiply(this.rest[`clavicle_${s}`].world.clone()));

    // Arms.
    for (const s of ['r', 'l'] as const) {
      const R = s === 'r';
      const target = v(R ? pose.handR : pose.handL);
      const pole = R ? pose.elbowR : pose.elbowL;
      const side = R ? RIGHT : RIGHT.clone().negate();
      const defPole = new THREE.Vector3().addScaledVector(UP, -1).addScaledVector(FWD, -0.6).addScaledVector(side, 0.5);
      this.limb(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, target, pole ? v(pole) : defPole);
      const fore = this.wpos(`hand_${s}`).sub(this.wpos(`lowerarm_${s}`)).normalize();
      const fingers = (R ? pose.fingersR : pose.fingersL) ? v((R ? pose.fingersR : pose.fingersL)!) : fore;
      const palmIn = side.clone().negate();
      const palm = (R ? pose.palmR : pose.palmL) ? v((R ? pose.palmR : pose.palmL)!) : palmIn;
      this.orient(`hand_${s}`, fingers.normalize(), palm.normalize());
      this.curl(s, (R ? pose.curlR : pose.curlL) ?? 0.25);
    }

    // Legs.
    for (const s of ['r', 'l'] as const) {
      const R = s === 'r';
      const target = v(R ? pose.footR : pose.footL);
      const knee = (R ? pose.kneeR : pose.kneeL) ?? [0, 0, 1];
      this.limb(`thigh_${s}`, `calf_${s}`, `foot_${s}`, target, v(knee));
      const toe = (R ? pose.toeR : pose.toeL) ?? [0, -0.55, 1];
      const t = v(toe).normalize();
      // Secondary: "up" for the foot, kept perpendicular to the toe direction.
      this.orient(`foot_${s}`, t, UP.clone().sub(t.clone().multiplyScalar(t.y)));
    }
    this.root.updateMatrixWorld(true);
  }
}

// ---- keyframes -> clip ----------------------------------------------------------------

/** A key lists only what changes; later keys inherit the rest from earlier ones. */
export type Key = { t: number; pose: Partial<Pose> };
type FullKey = { t: number; pose: Pose };

type Num = number | Vec | undefined;
function lerpField(a: Num, b: Num, k: number): Num {
  if (a === undefined || b === undefined) return k < 0.5 ? a : b;
  if (typeof a === 'number') return a + ((b as number) - a) * k;
  const bb = b as Vec;
  return [a[0] + (bb[0] - a[0]) * k, a[1] + (bb[1] - a[1]) * k, a[2] + (bb[2] - a[2]) * k];
}
/** Catmull-Rom through p0..p3 for one field (vectors component-wise). */
function crField(p0: Num, p1: Num, p2: Num, p3: Num, k: number): Num {
  if (p1 === undefined || p2 === undefined) return lerpField(p1, p2, k);
  const a = p0 ?? p1;
  const d = p3 ?? p2;
  const cr = (x0: number, x1: number, x2: number, x3: number) => {
    const k2 = k * k;
    const k3 = k2 * k;
    return 0.5 * (2 * x1 + (-x0 + x2) * k + (2 * x0 - 5 * x1 + 4 * x2 - x3) * k2 + (-x0 + 3 * x1 - 3 * x2 + x3) * k3);
  };
  if (typeof p1 === 'number') return cr(a as number, p1, p2 as number, d as number);
  const A = a as Vec;
  const B = p1 as Vec;
  const C = p2 as Vec;
  const D = d as Vec;
  return [cr(A[0], B[0], C[0], D[0]), cr(A[1], B[1], C[1], D[1]), cr(A[2], B[2], C[2], D[2])];
}

/** Pose at time t: smooth (Catmull-Rom) through the keys. Missing fields fall back to the previous key's. */
export function poseAt(keys: FullKey[], t: number): Pose {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const k1 = keys[i];
  const k2 = keys[Math.min(i + 1, keys.length - 1)];
  const k0 = keys[Math.max(i - 1, 0)];
  const k3 = keys[Math.min(i + 2, keys.length - 1)];
  const span = k2.t - k1.t || 1;
  const k = THREE.MathUtils.clamp((t - k1.t) / span, 0, 1);
  const out: Record<string, Num> = {};
  const fields = new Set([...Object.keys(k1.pose), ...Object.keys(k2.pose)]);
  for (const f of fields) {
    const g = (key: FullKey) => (key.pose as Record<string, Num>)[f];
    out[f] = crField(g(k0), g(k1) ?? g(k0), g(k2) ?? g(k1), g(k3), k);
  }
  return out as unknown as Pose;
}

/** Fill every key with the fields of the key before it, so each key is a full pose. */
export function fillKeys(keys: Key[]): FullKey[] {
  const out: FullKey[] = [];
  let prev: Pose | null = null;
  for (const k of keys) {
    const pose = { ...(prev ?? {}), ...k.pose } as Pose;
    out.push({ t: k.t, pose });
    prev = pose;
  }
  return out;
}

export function bakeClip(rig: Rig, name: string, rawKeys: Key[], fps = 30): THREE.AnimationClip {
  const keys = fillKeys(rawKeys);
  const dur = keys[keys.length - 1].t;
  const n = Math.max(2, Math.round(dur * fps) + 1);
  const names = Object.keys(rig.bones);
  const times = new Float32Array(n);
  const quats: Record<string, Float32Array> = Object.fromEntries(names.map((b) => [b, new Float32Array(n * 4)]));
  const hips = new Float32Array(n * 3);
  const prevQ: Record<string, THREE.Quaternion> = {};
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * dur;
    times[i] = t;
    rig.solve(poseAt(keys, t));
    for (const b of names) {
      const q = rig.bones[b].quaternion.clone();
      if (prevQ[b] && prevQ[b].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); // keep tracks continuous
      prevQ[b] = q;
      quats[b].set([q.x, q.y, q.z, q.w], i * 4);
    }
    const p = rig.bones.pelvis.position;
    hips.set([p.x, p.y, p.z], i * 3);
  }
  const tracks: THREE.KeyframeTrack[] = names.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, quats[b]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, hips));
  return new THREE.AnimationClip(name, dur, tracks);
}
