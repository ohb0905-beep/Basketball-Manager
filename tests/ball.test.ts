import * as THREE from 'three';
import { createBall } from '../src/ball/ball';
import { ARENA, BALL, COURT, HOOP, hoopCenter, type Side } from '../src/court/spec';
import { createPlayer } from '../src/player/controller';
import type { InputState } from '../src/input/input';
import { STEP_SEC, addBallBody, createPhysics, type Physics } from '../src/physics/world';
import type { Player } from '../src/player/controller';
import { arenaFixture } from './helpers/arenaFixture';

const R = BALL.diameterM / 2;
const idle = (): InputState => ({ move: { x: 0, z: 0 }, sprint: false, yaw: 0, pitch: 0, fireDown: false, pickup: false, recall: false });

async function world(): Promise<Physics> {
  const { colliders, hoops } = arenaFixture();
  return createPhysics(colliders, hoops);
}

/** A player that stands still at `eye`, looking along `fwd`. */
function fakePlayer(eye: THREE.Vector3, fwd: THREE.Vector3): Player {
  return { update() {}, eye: () => eye.clone(), forward: () => fwd.clone().normalize() };
}

function simulate(physics: Physics, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += STEP_SEC) {
    each?.();
    physics.step();
  }
}

test('clean free throw scores', async () => {
  const physics = await world();
  const hc = hoopCenter('home');
  const from = { x: -COURT.lengthM / 2 + COURT.ftLineFromBaselineM, y: 2.1, z: 0 };
  // Analytic launch speed for a 52 degree shot through the rim centre.
  const d = Math.abs(hc.x - from.x);
  const dy = hc.y - from.y;
  const th = (52 * Math.PI) / 180;
  const v = Math.sqrt((9.81 * d * d) / (2 * Math.cos(th) ** 2 * (d * Math.tan(th) - dy)));
  const body = addBallBody(physics, from);
  body.setLinvel({ x: -v * Math.cos(th), y: v * Math.sin(th), z: 0 }, true);
  let crossing: { x: number; z: number } | null = null;
  let prevY = from.y;
  simulate(physics, 2.0, () => {
    const p = body.translation();
    if (!crossing && prevY >= hc.y && p.y < hc.y && body.linvel().y < 0) crossing = { x: p.x, z: p.z };
    prevY = p.y;
  });
  expect(crossing).not.toBeNull();
  expect(Math.hypot(crossing!.x - hc.x, crossing!.z - hc.z)).toBeLessThan(0.15);
});

test('max-power shot into backboard does not tunnel', async () => {
  const physics = await world();
  const body = addBallBody(physics, { x: -9, y: 3.45, z: 0.5 });
  body.setLinvel({ x: -12, y: 0, z: 0 }, true);
  const boardBack = -COURT.lengthM / 2 + HOOP.backboardFromBaselineM - HOOP.backboardThicknessM;
  let minX = Infinity;
  simulate(physics, 1.0, () => (minX = Math.min(minX, body.translation().x)));
  expect(minX).toBeGreaterThan(boardBack);
  expect(body.linvel().x).toBeGreaterThan(0); // it bounced back toward centre court
});

test('scores are reported once when the ball drops through the rim', async () => {
  const physics = await world();
  const scored: Side[] = [];
  const hc = hoopCenter('home');
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(hc.x, 1.75, 3), new THREE.Vector3(0, 0, -1)), { onScore: (s) => scored.push(s) });
  ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.update(STEP_SEC, idle()); // tiny shot, then place it above the rim
  ball.body.setTranslation({ x: hc.x, y: hc.y + 0.6, z: hc.z }, true);
  ball.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  simulate(physics, 1.5, () => ball.update(STEP_SEC, idle()));
  expect(scored).toEqual(['home']);
});

test('cancels charge when pointer lock is lost', async () => {
  const physics = await world();
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(0, 1.75, 0), new THREE.Vector3(0, 0, 1)));
  for (let i = 0; i < 60; i++) ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.cancelCharge();
  ball.update(STEP_SEC, { ...idle(), fireDown: true }); // button still physically down
  ball.update(STEP_SEC, idle()); // released afterwards
  expect(ball.state).toBe('held');
});

test('respawns ball stuck on top of backboard', async () => {
  const physics = await world();
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(-8, 1.75, 0), new THREE.Vector3(-1, 0, 0)));
  ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.update(STEP_SEC, idle());
  expect(ball.state).toBe('flying');
  const topY = HOOP.backboardBottomM + HOOP.backboardHeightM + R + 0.005;
  const boardX = -COURT.lengthM / 2 + HOOP.backboardFromBaselineM - HOOP.backboardThicknessM / 2;
  ball.body.setTranslation({ x: boardX, y: topY, z: 0 }, true);
  ball.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  ball.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  simulate(physics, 3.5, () => ball.update(STEP_SEC, idle()));
  expect(ball.state).toBe('held');
});

test('respawns ball that left the arena', async () => {
  const physics = await world();
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(0, 1.75, 0), new THREE.Vector3(0, 0, 1)));
  ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.update(STEP_SEC, idle());
  ball.body.setTranslation({ x: 0, y: 5, z: 25 }, true);
  ball.update(STEP_SEC, idle());
  expect(ball.state).toBe('held');
});

test('holding the ball while looking down does not push the player', async () => {
  const physics = await world();
  const player = createPlayer(physics, new THREE.Vector3(0, 0, -5));
  const ball = createBall(physics, player);
  const input = { ...idle(), move: { x: 0, z: 1 }, yaw: 0, pitch: -0.8 }; // walk toward +Z looking ~45 deg down
  const z0 = player.eye().z;
  simulate(physics, 1.0, () => {
    player.update(STEP_SEC, input);
    ball.update(STEP_SEC, input);
  });
  expect(player.eye().z - z0).toBeGreaterThan(3.5); // ~4 m/s walk, not shoved backward
});

test('ball that lands behind a wall returns within 2 s', async () => {
  const physics = await world();
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(0, 1.75, 0), new THREE.Vector3(0, 0, 1)));
  ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.update(STEP_SEC, idle());
  ball.body.setTranslation({ x: 0, y: 1.0, z: ARENA.walkable.zMax + 1.5 }, true); // over the stands
  ball.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  simulate(physics, 2.0, () => ball.update(STEP_SEC, idle()));
  expect(ball.state).toBe('held');
});

test('the ball flies over the player-only walls instead of bouncing off them', async () => {
  const physics = await world();
  const body = addBallBody(physics, { x: 0, y: 1.5, z: ARENA.walkable.zMax - 1.5 });
  body.setLinvel({ x: 0, y: 0, z: 6 }, true);
  simulate(physics, 0.6);
  expect(body.translation().z).toBeGreaterThan(ARENA.walkable.zMax + 1.0);
});

test('max-power shot into the front of the rim does not tunnel', async () => {
  const physics = await world();
  const hc = hoopCenter('home');
  const ringR = HOOP.rimInnerDiameterM / 2 + HOOP.rimTubeRadiusM;
  // Start just in front of the rim so gravity can't drop the ball under it before contact.
  const body = addBallBody(physics, { x: hc.x + 0.8, y: hc.y, z: 0 });
  body.setLinvel({ x: -12, y: 0, z: 0 }, true);
  let minX = Infinity;
  simulate(physics, 0.6, () => (minX = Math.min(minX, body.translation().x)));
  expect(minX).toBeGreaterThan(hc.x + ringR - R - 0.02); // stopped at the front tube
});

test('E picks up a loose ball within 2 m', async () => {
  const physics = await world();
  const ball = createBall(physics, fakePlayer(new THREE.Vector3(0, 1.75, 0), new THREE.Vector3(0, 0, 1)));
  ball.update(STEP_SEC, { ...idle(), fireDown: true });
  ball.update(STEP_SEC, idle());
  ball.body.setTranslation({ x: 0, y: R, z: 1.2 }, true);
  ball.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  simulate(physics, 0.3, () => ball.update(STEP_SEC, idle()));
  expect(ball.state).toBe('loose');
  ball.update(STEP_SEC, { ...idle(), pickup: true });
  expect(ball.state).toBe('held');
});
