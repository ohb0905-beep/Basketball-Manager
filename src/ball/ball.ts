// The basketball: held in the hands (kinematic), shot (dynamic), loose on the floor,
// picked up with E, recalled with R, and auto-respawned when out of reach.
import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { ARENA, BALL, HOOP, hoopCenter, type Side } from '../court/spec';
import type { InputState } from '../input/input';
import { addBallBody, type Physics } from '../physics/world';
import type { Player } from '../player/controller';
import { chargeFromHoldMs, releasePoint, shotVelocity } from './shot';

export type BallState = 'held' | 'flying' | 'loose';

export type Ball = {
  readonly state: BallState;
  /** 0..1 while the shot button is held, else 0 (for the HUD gauge). */
  readonly charge: number;
  update(dt: number, input: InputState): void;
  recall(): void;
  cancelCharge(): void;
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
};

const R = BALL.diameterM / 2;
const PICKUP_RANGE = 2.0;
const BACKSPIN = 15; // rad/s
const STUCK_HEIGHT = 3.2;
const STUCK_SEC = 3;
const OUT = { y: -1, x: 30, z: 22 };
/** Seconds the ball may spend beyond the player walls (over the stands) before respawning. */
const OUTSIDE_SEC = 1.0;
const WALK = ARENA.walkable;

export function createBall(physics: Physics, player: Player, opts: { onScore?: (side: Side) => void } = {}): Ball {
  const { rapier } = physics;
  const body = addBallBody(physics, releasePoint(player.eye(), player.forward()));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 20), new THREE.MeshStandardMaterial({ color: 0xc9561f, roughness: 0.75 }));
  mesh.name = 'Basketball';

  let state: BallState = 'held';
  let charging = false;
  let holdMs = 0;
  let ignoreUntilRelease = false;
  let stuckSec = 0;
  let outsideSec = 0;
  let prevY = body.translation().y;
  const collider = body.collider(0);
  const scoredLatch: Record<Side, boolean> = { home: false, away: false };
  const hoops = { home: hoopCenter('home'), away: hoopCenter('away') };
  const rimInner = HOOP.rimInnerDiameterM / 2;

  const toHands = () => {
    state = 'held';
    charging = false;
    holdMs = 0;
    stuckSec = 0;
    outsideSec = 0;
    scoredLatch.home = scoredLatch.away = false;
    collider.setEnabled(false); // a held ball touches nothing
    body.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const p = releasePoint(player.eye(), player.forward());
    body.setTranslation(p, true);
    prevY = p.y;
  };
  toHands();

  const shoot = (charge: number) => {
    const fwd = player.forward();
    const p = releasePoint(player.eye(), fwd);
    body.setBodyType(rapier.RigidBodyType.Dynamic, true);
    body.setTranslation(p, true);
    collider.setEnabled(true);
    body.setLinvel(shotVelocity(fwd, charge), true);
    // Backspin: spin about the shooter's right axis so the ball's top moves backward.
    const right = new THREE.Vector3(fwd.x, 0, fwd.z).normalize().cross(new THREE.Vector3(0, 1, 0)).normalize();
    body.setAngvel({ x: right.x * BACKSPIN, y: 0, z: right.z * BACKSPIN }, true);
    state = 'flying';
    prevY = p.y;
  };

  return {
    get state() {
      return state;
    },
    get charge() {
      return charging ? chargeFromHoldMs(holdMs) : 0;
    },
    mesh,
    body,
    update(dt, input) {
      if (!input.fireDown) ignoreUntilRelease = false;
      if (input.recall) toHands();

      if (state === 'held') {
        body.setNextKinematicTranslation(releasePoint(player.eye(), player.forward()));
        if (input.fireDown && !ignoreUntilRelease) {
          if (charging) holdMs += dt * 1000;
          charging = true;
        } else if (charging && !input.fireDown) {
          shoot(chargeFromHoldMs(holdMs));
          charging = false;
          holdMs = 0;
        }
      } else {
        const p = body.translation();
        const v = body.linvel();
        // Score: centre passes down through a rim's plane inside the ring.
        for (const side of ['home', 'away'] as const) {
          const h = hoops[side];
          const inside = Math.hypot(p.x - h.x, p.z - h.z) < rimInner;
          if (!scoredLatch[side] && prevY >= h.y && p.y < h.y && v.y < 0 && inside) {
            scoredLatch[side] = true;
            opts.onScore?.(side);
          }
          if (p.y > h.y + 0.5) scoredLatch[side] = false;
        }
        prevY = p.y;

        const outside = p.x < WALK.xMin || p.x > WALK.xMax || p.z < WALK.zMin || p.z > WALK.zMax;
        outsideSec = outside ? outsideSec + dt : 0;
        if (p.y < OUT.y || Math.abs(p.x) > OUT.x || Math.abs(p.z) > OUT.z || outsideSec > OUTSIDE_SEC) {
          toHands(); // gone into the stands (no colliders there) or out of the building
        } else {
          const still = Math.hypot(v.x, v.y, v.z) < 0.05;
          stuckSec = p.y > STUCK_HEIGHT && still ? stuckSec + dt : 0;
          if (stuckSec > STUCK_SEC) toHands();
          else if (state === 'flying' && p.y <= R + 0.02) state = 'loose';
          else if (input.pickup && player.eye().distanceTo(new THREE.Vector3(p.x, p.y, p.z)) < PICKUP_RANGE) toHands();
        }
      }

      const t = body.translation();
      const r = body.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(r.x, r.y, r.z, r.w);
    },
    recall: toHands,
    cancelCharge() {
      charging = false;
      holdMs = 0;
      ignoreUntilRelease = true;
    },
  };
}
