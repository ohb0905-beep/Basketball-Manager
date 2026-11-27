import * as THREE from 'three';
import { COURT } from '../src/court/spec';
import type { InputState } from '../src/input/input';
import { createPhysics } from '../src/physics/world';
import { createPlayer } from '../src/player/controller';
import { arenaFixture } from './helpers/arenaFixture';

const idle = (): InputState => ({ move: { x: 0, z: 0 }, sprint: false, yaw: 0, pitch: 0, fireDown: false, pickup: false, recall: false });

async function setup(start: THREE.Vector3) {
  const { colliders, hoops } = arenaFixture();
  const physics = await createPhysics(colliders, hoops);
  return { physics, player: createPlayer(physics, start) };
}

function run(physics: { step(): void }, player: { update(dt: number, i: InputState): void }, input: InputState, seconds: number) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    player.update(dt, input);
    physics.step();
    physics.step();
  }
}

test('player cannot leave the walkable area', async () => {
  const { physics, player } = await setup(new THREE.Vector3(0, 0, 0));
  const input = { ...idle(), move: { x: 0, z: 1 }, sprint: true, yaw: 0 }; // yaw 0 looks toward +Z
  run(physics, player, input, 10);
  const wallInnerZ = COURT.widthM / 2 + 3.2;
  expect(player.eye().z).toBeLessThan(wallInnerZ);
  expect(player.eye().z).toBeGreaterThan(wallInnerZ - 1.0); // it actually walked to the wall
});

test('player cannot walk through stanchion', async () => {
  const { physics, player } = await setup(new THREE.Vector3(-10, 0, 0));
  const input = { ...idle(), move: { x: 0, z: 1 }, yaw: -Math.PI / 2 }; // facing -X
  run(physics, player, input, 8);
  const stanchionFaceX = -COURT.lengthM / 2; // collider spans to the baseline
  expect(player.eye().x).toBeGreaterThan(stanchionFaceX);
});

test('eye height is 1.75m on the floor and forward follows yaw', async () => {
  const { physics, player } = await setup(new THREE.Vector3(0, 0, 0));
  run(physics, player, { ...idle(), yaw: Math.PI / 2 }, 0.5);
  expect(player.eye().y).toBeCloseTo(1.75, 1);
  const f = player.forward();
  expect(f.x).toBeCloseTo(1, 3); // yaw +90 deg looks toward +X
  expect(f.z).toBeCloseTo(0, 3);
});
