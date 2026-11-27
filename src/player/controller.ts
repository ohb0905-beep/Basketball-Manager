// First-person kinematic character (Rapier KinematicCharacterController).
import * as THREE from 'three';
import { ARENA } from '../court/spec';
import type { InputState } from '../input/input';
import { PLAYER_GROUPS, PLAYER_MOVE_FILTER, type Physics } from '../physics/world';

export type Player = {
  update(dt: number, input: InputState): void;
  eye(): THREE.Vector3;
  forward(): THREE.Vector3;
};

const RADIUS = 0.3;
const HEIGHT = 1.8;
const HALF_SEGMENT = (HEIGHT - 2 * RADIUS) / 2;
const WALK = 4.0;
const SPRINT = 7.0;
const GRAVITY = 9.81;
const OFFSET = 0.02;

export function createPlayer(physics: Physics, start: THREE.Vector3): Player {
  const { rapier, world } = physics;
  // Start a few cm up: beginning in exact contact lets the controller sink into the floor.
  const body = world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + HEIGHT / 2 + 0.05, start.z));
  const collider = world.createCollider(rapier.ColliderDesc.capsule(HALF_SEGMENT, RADIUS).setCollisionGroups(PLAYER_GROUPS), body);
  // No snap-to-ground: on Rapier 0.21 it pulled the capsule into the floor a few mm per frame.
  const controller = world.createCharacterController(OFFSET);
  controller.setApplyImpulsesToDynamicBodies(true);

  let vy = 0;
  let yaw = 0;
  let pitch = 0;
  const eye = new THREE.Vector3();
  const fwd = new THREE.Vector3();

  return {
    update(dt, input) {
      yaw = input.yaw;
      pitch = input.pitch;
      const speed = input.sprint ? SPRINT : WALK;
      // Forward (flat) and right vectors for yaw; yaw 0 looks toward +Z.
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = -fz;
      const rz = fx;
      let mx = fx * input.move.z + rx * input.move.x;
      let mz = fz * input.move.z + rz * input.move.x;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }
      vy -= GRAVITY * dt;
      // The sweep ignores the ball: a held or loose ball must never shove the player.
      controller.computeColliderMovement(collider, { x: mx * speed * dt, y: vy * dt, z: mz * speed * dt }, undefined, PLAYER_MOVE_FILTER);
      const m = controller.computedMovement();
      if (controller.computedGrounded()) vy = 0;
      const p = body.translation();
      body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    },
    eye() {
      const p = body.translation();
      // The controller floats the capsule OFFSET above the floor; measure eye height from the floor.
      return eye.set(p.x, p.y - HEIGHT / 2 - OFFSET + ARENA.eyeHeightM, p.z);
    },
    forward() {
      const cp = Math.cos(pitch);
      return fwd.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
    },
  };
}
