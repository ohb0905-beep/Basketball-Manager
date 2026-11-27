// Pure shot maths: charge from hold time, launch velocity, release point.
import * as THREE from 'three';

type V3 = { x: number; y: number; z: number };

export const MIN_SPEED = 4;
export const MAX_SPEED = 12;
export const LIFT_DEG = 8;
export const FULL_CHARGE_MS = 1000;

/** 0..1 over one second of holding the button, then held at 1. */
export function chargeFromHoldMs(ms: number): number {
  return Math.min(1, Math.max(0, ms / FULL_CHARGE_MS));
}

/** Launch velocity: aim direction tilted up by LIFT_DEG, speed 4..12 m/s by charge. */
export function shotVelocity(forward: V3, charge: number): V3 {
  const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, Math.max(0, charge));
  const horiz = Math.hypot(forward.x, forward.z);
  const hx = horiz > 1e-6 ? forward.x / horiz : 0;
  const hz = horiz > 1e-6 ? forward.z / horiz : 1;
  const pitch = Math.atan2(forward.y, horiz) + (LIFT_DEG * Math.PI) / 180;
  const c = Math.cos(pitch);
  return { x: speed * c * hx, y: speed * Math.sin(pitch), z: speed * c * hz };
}

/** Where the ball sits in the hands: in front of and below the eye (chest/chin height, so it
 * frames the bottom of the view instead of covering the crosshair). Far enough forward
 * (0.55 m) that the ball (r 0.12) clears the player capsule (r 0.3). */
export function releasePoint(eye: THREE.Vector3, forward: THREE.Vector3): THREE.Vector3 {
  return eye.clone().addScaledVector(forward, 0.55).add(new THREE.Vector3(0, -0.32, 0));
}
