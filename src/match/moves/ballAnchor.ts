// Where the ball is during a move, from the live hand bones. A move's ball track is a list
// of [time, hold]; between two consecutive holds the ball moves in a straight line (a hand
// to a floor point and on to the other hand is a bounce), and 'free' means released.
import * as THREE from 'three';
import type { BallHold } from './clips';

const BALL_R = 0.12;

export class HandAnchor {
  private readonly rest: Record<'l' | 'r', { q: THREE.Quaternion; finger: THREE.Vector3 }>;

  /**
   * Call while the skeleton is in its rest pose and its root has no rotation.
   * `space` is the object whose local frame is the moves' character space (the scaled body).
   */
  constructor(
    private readonly bones: Record<string, THREE.Bone>,
    private readonly scale = 1,
    private readonly space?: THREE.Object3D,
  ) {
    const mk = (s: 'l' | 'r') => {
      const h = bones[`hand_${s}`];
      const m = bones[`middle_01_${s}`];
      const q = h.getWorldQuaternion(new THREE.Quaternion());
      const finger = m.getWorldPosition(new THREE.Vector3()).sub(h.getWorldPosition(new THREE.Vector3())).normalize();
      return { q, finger };
    };
    this.rest = { l: mk('l'), r: mk('r') };
  }

  /** Ball centre held by one hand: in front of the palm, over the middle of the hand. */
  hand(s: 'l' | 'r', out = new THREE.Vector3()): THREE.Vector3 {
    const h = this.bones[`hand_${s}`];
    const rel = h.getWorldQuaternion(new THREE.Quaternion()).multiply(this.rest[s].q.clone().invert());
    const finger = this.rest[s].finger.clone().applyQuaternion(rel);
    const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(rel);
    return h.getWorldPosition(out).addScaledVector(finger, 0.075 * this.scale).addScaledVector(palm, (BALL_R + 0.015) * this.scale);
  }

  /** Position for one hold (null for 'free'). */
  at(hold: BallHold, out = new THREE.Vector3()): THREE.Vector3 | null {
    if (hold === 'free') return null;
    if (Array.isArray(hold)) {
      out.set(hold[0], hold[1], hold[2]);
      return this.space ? this.space.localToWorld(out) : out;
    }
    if (hold === 'both') return this.hand('r', out).add(this.hand('l', new THREE.Vector3())).multiplyScalar(0.5);
    return this.hand(hold === 'R' ? 'r' : 'l', out);
  }

  /** Ball position at time t of a ball track (null once released). */
  track(ball: [number, BallHold][], t: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    let i = 0;
    while (i < ball.length - 1 && ball[i + 1][0] <= t) i++;
    const [t0, h0] = ball[i];
    const a = this.at(h0, out);
    if (!a) return null;
    const next = ball[i + 1];
    if (!next || next[1] === 'free' || t < t0) return a;
    const b = this.at(next[1], new THREE.Vector3())!;
    return a.lerp(b, THREE.MathUtils.clamp((t - t0) / (next[0] - t0), 0, 1));
  }
}

export function holdAt(ball: [number, BallHold][], t: number): BallHold {
  let h: BallHold = ball[0][1];
  for (const [from, hold] of ball) if (t >= from) h = hold;
  return h;
}
