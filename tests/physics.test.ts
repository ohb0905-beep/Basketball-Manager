import { BALL } from '../src/court/spec';
import { FixedStepper, addBallBody, createPhysics } from '../src/physics/world';
import { arenaFixture } from './helpers/arenaFixture';

test('FixedStepper clamps long frames', () => {
  const s = new FixedStepper(1 / 120, 0.25);
  let steps = 0;
  expect(s.advance(5.0, () => steps++)).toBe(30);
  expect(steps).toBe(30);
});

test('FixedStepper carries remainder', () => {
  const s = new FixedStepper(1 / 120, 0.25);
  let steps = 0;
  s.advance(1 / 240, () => steps++);
  s.advance(1 / 240 + 1e-9, () => steps++);
  expect(steps).toBe(1);
});

test('ball dropped from 1.8m bounces to 1.2..1.4m', async () => {
  const { colliders, hoops } = arenaFixture();
  const physics = await createPhysics(colliders, hoops);
  const r = BALL.diameterM / 2;
  const ball = addBallBody(physics, { x: 0, y: 1.8 + r, z: 0 });
  let touched = false;
  let apex = 0;
  for (let i = 0; i < 120 * 3; i++) {
    physics.step();
    const v = ball.linvel();
    const y = ball.translation().y - r;
    if (!touched && v.y > 0) touched = true;
    if (touched) apex = Math.max(apex, y);
    if (touched && v.y < 0 && apex > 0.5) break;
  }
  expect(apex).toBeGreaterThanOrEqual(1.2);
  expect(apex).toBeLessThanOrEqual(1.4);
});
