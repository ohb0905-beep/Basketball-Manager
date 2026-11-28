import { BALL_R, makeDribble, sampleDribble } from '../src/match/dribble';

// Stationary, walking, running and a low, quick dribble (period s, catch and release heights m).
const CASES: [number, number, number][] = [
  [0.45, 0.85, 0.75],
  [0.6, 0.95, 0.85],
  [0.75, 1.0, 0.9],
  [0.33, 0.66, 0.58],
];

describe.each(CASES)('period %s, catch %s, release %s', (period, catchY, releaseY) => {
  const d = makeDribble(period, catchY, releaseY);
  const N = 2000;
  const s = Array.from({ length: N + 1 }, (_, i) => sampleDribble(d, i / N));

  test('the ball comes back to the hand on time and at the catch height', () => {
    expect(sampleDribble(d, 0).ballY).toBeCloseTo(catchY, 6);
    expect(sampleDribble(d, 0.999999).ballY).toBeCloseTo(catchY, 3);
  });

  test('it touches the floor once per cycle and never goes through it', () => {
    let bounces = 0;
    for (let i = 1; i < N; i++) {
      expect(s[i].ballY).toBeGreaterThanOrEqual(BALL_R - 1e-9);
      if (s[i].ballY < s[i - 1].ballY && s[i].ballY <= s[i + 1].ballY) bounces++;
    }
    expect(bounces).toBe(1);
    expect(Math.min(...s.map((x) => x.ballY))).toBeCloseTo(BALL_R, 2);
  });

  test('the hand never passes through the ball and moves like an arm, not a piston', () => {
    for (const x of s) if (!x.inHand) expect(x.handY).toBeGreaterThanOrEqual(x.ballY - 1e-9);
    const hs = s.map((x) => x.handY);
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.35);
  });

  test('the ball is in the hand for the contact part of the cycle only', () => {
    const inHand = s.filter((x) => x.inHand).length / s.length;
    expect(inHand).toBeCloseTo(d.contact, 2);
  });
});
