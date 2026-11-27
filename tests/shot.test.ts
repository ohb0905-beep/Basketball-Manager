import { chargeFromHoldMs, shotVelocity } from '../src/ball/shot';

test('chargeFromHoldMs ramps 0..1 over one second and saturates', () => {
  expect(chargeFromHoldMs(0)).toBe(0);
  expect(chargeFromHoldMs(500)).toBeCloseTo(0.5, 6);
  expect(chargeFromHoldMs(1000)).toBe(1);
  expect(chargeFromHoldMs(3000)).toBe(1);
  expect(chargeFromHoldMs(-50)).toBe(0);
});

test('shotVelocity magnitude is 4 at charge 0 and 12 at charge 1', () => {
  const f = { x: 0, y: 0, z: 1 };
  const mag = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);
  expect(mag(shotVelocity(f, 0))).toBeCloseTo(4, 6);
  expect(mag(shotVelocity(f, 1))).toBeCloseTo(12, 6);
});

test('shotVelocity adds 8 degrees of lift to the aim direction', () => {
  const v = shotVelocity({ x: 1, y: 0, z: 0 }, 0.5);
  const elevation = (Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180) / Math.PI;
  expect(elevation).toBeCloseTo(8, 4);
  expect(v.z).toBeCloseTo(0, 6);
});
