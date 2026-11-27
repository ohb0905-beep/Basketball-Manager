// Rapier world built from the arena's Collider_* boxes plus precise hoop geometry.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { BALL, HOOP, type Side } from '../court/spec';

export const STEP_SEC = 1 / 120;

/** Collision layers. Walls only stop the player (the ball flies over them into the stands
 * and is respawned); the player's movement query ignores the ball. */
export const LAYER = { WORLD: 0x1, WALL: 0x2, PLAYER: 0x4, BALL: 0x8 } as const;
export const groups = (member: number, filter: number): number => (member << 16) | filter;
export const PLAYER_GROUPS = groups(LAYER.PLAYER, LAYER.WORLD | LAYER.WALL | LAYER.BALL);
/** What the character controller's sweep may hit: never the ball. */
export const PLAYER_MOVE_FILTER = groups(LAYER.PLAYER, LAYER.WORLD | LAYER.WALL);
const WORLD_GROUPS = groups(LAYER.WORLD, LAYER.PLAYER | LAYER.BALL);
const WALL_GROUPS = groups(LAYER.WALL, LAYER.PLAYER);
const BALL_GROUPS = groups(LAYER.BALL, LAYER.WORLD | LAYER.PLAYER);

/** Fixed-timestep accumulator. Long frames (tab hidden, hitches) are clamped so the
 * simulation never tries to catch up seconds of time in one go. */
export class FixedStepper {
  private acc = 0;
  constructor(
    private readonly stepSec = STEP_SEC,
    private readonly maxFrameSec = 0.25,
  ) {}

  advance(frameSec: number, step: () => void): number {
    this.acc += Math.min(Math.max(frameSec, 0), this.maxFrameSec);
    let n = 0;
    while (this.acc >= this.stepSec - 1e-9) {
      step();
      this.acc -= this.stepSec;
      n++;
    }
    return n;
  }
}

export type Physics = {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  step(): void;
  /** Collider handles of both rims, for score/sound hooks. */
  rimHandles: Set<number>;
};

const RIM_SEGMENTS = 16;
let rapierReady: Promise<void> | null = null;

export async function createPhysics(colliders: THREE.Mesh[], hoops: Record<Side, THREE.Object3D>): Promise<Physics> {
  rapierReady ??= RAPIER.init();
  await rapierReady;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP_SEC;

  // Floor: top face at y = 0.
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(60, 0.5, 60).setTranslation(0, -0.5, 0).setRestitution(BALL.restitution).setFriction(0.7).setCollisionGroups(WORLD_GROUPS),
  );

  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  const h = new THREE.Vector3();
  for (const mesh of colliders) {
    mesh.updateWorldMatrix(true, false);
    box.setFromObject(mesh);
    box.getCenter(c);
    box.getSize(h).multiplyScalar(0.5);
    const isWall = mesh.name.startsWith('Collider_Wall');
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
        .setTranslation(c.x, c.y, c.z)
        .setFriction(0.5)
        .setCollisionGroups(isWall ? WALL_GROUPS : WORLD_GROUPS),
    );
  }

  const rimHandles = new Set<number>();
  const ringR = HOOP.rimInnerDiameterM / 2 + HOOP.rimTubeRadiusM;
  const q = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (const side of ['home', 'away'] as const) {
    const hoop = hoops[side];
    hoop.updateWorldMatrix(true, true);
    const center = new THREE.Vector3().setFromMatrixPosition(hoop.matrixWorld);
    // Rim: a closed ring of thin capsules (a torus approximation the ball can roll on).
    for (let i = 0; i < RIM_SEGMENTS; i++) {
      const a0 = (2 * Math.PI * i) / RIM_SEGMENTS;
      const a1 = (2 * Math.PI * (i + 1)) / RIM_SEGMENTS;
      const p0 = new THREE.Vector3(center.x + ringR * Math.cos(a0), center.y, center.z + ringR * Math.sin(a0));
      const p1 = new THREE.Vector3(center.x + ringR * Math.cos(a1), center.y, center.z + ringR * Math.sin(a1));
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const dir = p1.clone().sub(p0);
      q.setFromUnitVectors(yAxis, dir.clone().normalize());
      const col = world.createCollider(
        RAPIER.ColliderDesc.capsule(dir.length() / 2, HOOP.rimTubeRadiusM)
          .setTranslation(mid.x, mid.y, mid.z)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          .setRestitution(BALL.rimRestitution)
          .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setFriction(0.4)
          .setCollisionGroups(WORLD_GROUPS),
      );
      rimHandles.add(col.handle);
    }
    const board = hoop.getObjectByName(`Backboard_${side}`);
    if (board) {
      box.setFromObject(board);
      box.getCenter(c);
      box.getSize(h).multiplyScalar(0.5);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
          .setTranslation(c.x, c.y, c.z)
          .setRestitution(BALL.backboardRestitution)
          .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setFriction(0.3)
          .setCollisionGroups(WORLD_GROUPS),
      );
    }
  }

  return { rapier: RAPIER, world, step: () => world.step(), rimHandles };
}

/** Dynamic basketball body (CCD on so fast shots cannot tunnel through the rim or board). */
export function addBallBody(physics: Physics, at: { x: number; y: number; z: number }): RAPIER.RigidBody {
  const { world } = physics;
  const body = world.createRigidBody(
    // No linear damping: pure ballistic flight. Even 2%/s made a clean free throw land
    // ~13 cm short, and the ball only has ~11 cm of clearance inside the rim.
    RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setCcdEnabled(true).setAngularDamping(0.25),
  );
  world.createCollider(
    RAPIER.ColliderDesc.ball(BALL.diameterM / 2).setMass(BALL.massKg).setRestitution(BALL.restitution).setFriction(0.7).setCollisionGroups(BALL_GROUPS),
    body,
  );
  return body;
}
