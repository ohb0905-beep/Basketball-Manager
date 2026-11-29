import { makeRng } from '../../src/manager/rng';
import { makeSchedule } from '../../src/manager/schedule';

const ids = Array.from({ length: 30 }, (_, i) => `t${i}`);
const s = makeSchedule(ids, 82, makeRng(1));

test('every team plays 82 games, about half at home, every opponent 2 to 4 times', () => {
  expect(s).toHaveLength((30 * 82) / 2);
  for (const t of ids) {
    const mine = s.filter((g) => g.homeId === t || g.awayId === t);
    expect(mine).toHaveLength(82);
    const home = mine.filter((g) => g.homeId === t).length;
    expect(home).toBeGreaterThanOrEqual(40);
    expect(home).toBeLessThanOrEqual(42);
    for (const o of ids.filter((x) => x !== t)) {
      const n = mine.filter((g) => g.homeId === o || g.awayId === o).length;
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(4);
    }
  }
});

test('nobody plays twice on one day; days run in order from 0', () => {
  const days = new Set(s.map((g) => g.day));
  for (const d of days) {
    const teams = s.filter((g) => g.day === d).flatMap((g) => [g.homeId, g.awayId]);
    expect(new Set(teams).size).toBe(teams.length);
  }
  expect(s.map((g) => g.day)).toEqual([...s.map((g) => g.day)].sort((a, b) => a - b));
  expect(Math.min(...days)).toBe(0);
});

test('ids unique; same seed same schedule; small leagues work; odd inputs throw', () => {
  expect(new Set(s.map((g) => g.id)).size).toBe(s.length);
  expect(makeSchedule(ids, 82, makeRng(1))).toEqual(s);
  expect(makeSchedule(['a', 'b', 'c', 'd'], 6, makeRng(1))).toHaveLength(12);
  expect(() => makeSchedule(ids, 81, makeRng(1))).toThrow();
  // Season lengths with an odd number of full cycles stay balanced too.
  for (const g of [30, 88, 58, 116]) {
    const sch = makeSchedule(ids, g, makeRng(2));
    for (const t of ids) {
      const home = sch.filter((x) => x.homeId === t).length;
      expect(Math.abs(home - g / 2)).toBeLessThanOrEqual(1);
    }
  }
  expect(() => makeSchedule(['a', 'b', 'c'], 4, makeRng(1))).toThrow();
});
