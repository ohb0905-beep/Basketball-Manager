import { COURT, HOOP, BALL, ARENA, hoopCenter } from '../src/court/spec';

test('court matches NBA spec', () => {
  expect(COURT.lengthM).toBe(28.65);
  expect(COURT.widthM).toBe(15.24);
  expect(COURT.threePtRadiusM).toBe(7.24);
  expect(COURT.cornerThreeM).toBe(6.71);
  expect(COURT.laneWidthM).toBe(4.88);
  expect(COURT.ftLineFromBaselineM).toBe(5.79);
});

test('hoop geometry', () => {
  expect(HOOP.rimHeightM).toBe(3.05);
  expect(HOOP.rimInnerDiameterM).toBe(0.457);
  expect(HOOP.backboardWidthM).toBe(1.83);
  expect(HOOP.backboardHeightM).toBe(1.07);
  const h = hoopCenter('home');
  expect(h.x).toBeCloseTo(-14.325 + 1.6, 3);
  expect(h.y).toBe(3.05);
  expect(h.z).toBe(0);
  expect(hoopCenter('away').x).toBeCloseTo(14.325 - 1.6, 3);
});

test('ball and arena', () => {
  expect(BALL.diameterM).toBe(0.24);
  expect(BALL.massKg).toBe(0.62);
  expect(ARENA.scoreboard).toEqual({ widthM: 25.22, lengthM: 16.05, heightM: 14.53 });
});
